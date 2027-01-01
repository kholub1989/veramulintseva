/**
 * Writes the CMS content (content/*.json, edited by Vera in /admin) into the
 * marked regions of index.html, so the deployed page stays plain static HTML.
 * Runs automatically before `npm run dev` and `npm run build`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* CONFIG */
const ROOT_URL = new URL('../', import.meta.url);
const INDEX_PATH = fileURLToPath(new URL('index.html', ROOT_URL));
const CONTENT_DIR = new URL('content/', ROOT_URL);

/** Spec of every compressed video; reserves the space before it loads. */
const VIDEO_WIDTH = 720;
const VIDEO_HEIGHT = 1280;

const PHOTO_SIZES = '(max-width: 900px) 50vw, 440px';
const PHOTO_SHAPES = ['portrait', 'square'];
const DEFAULT_PHOTO_SHAPE = 'portrait';

/** Above this many categories, the filter pills become one dropdown. */
const MAX_FILTER_PILLS = 8;

const INDENT = {
  item: '          ',
  child: '            ',
  grandchild: '              ',
  greatGrandchild: '                ',
};

/* HELPERS */

/**
 * Escapes text for use inside HTML text or a double-quoted attribute.
 *
 * @param {unknown} value
 * @returns {string}
 */
const escapeHtml = (value) => {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

/**
 * @param {unknown} value
 * @returns {boolean} True for a non-empty string.
 */
const isFilled = (value) => {
  return typeof value === 'string' && value.trim() !== '';
};

/**
 * Reads `items` from one content file.
 *
 * @param {string} fileName
 * @returns {object[]}
 */
const readItems = (fileName) => {
  const filePath = fileURLToPath(new URL(fileName, CONTENT_DIR));

  try {
    const data = JSON.parse(readFileSync(filePath, 'utf8'));

    return Array.isArray(data?.items) ? data.items : [];
  } catch (error) {
    throw new Error(`Could not read ${filePath}: ${error.message}`);
  }
};

/**
 * Logs a skipped item without failing the build, so one bad entry doesn't
 * keep every other change from going live.
 *
 * @param {string} kind
 * @param {number} index
 * @param {string} reason
 * @returns {void}
 */
const warnSkipped = (kind, index, reason) => {
  console.warn(`[sync-content] Skipped ${kind} #${index + 1}: ${reason}`);
};

/* RENDERERS */

/**
 * @param {{ id: string, label: string }[]} categories
 * @returns {string} The "All" button followed by one button per category.
 */
const renderFilterPills = (categories) => {
  const renderButton = (id, label, isActive) => {
    return [
      `${INDENT.item}<button class="filter-button${isActive ? ' is-active' : ''}" type="button" data-filter="${escapeHtml(id)}" aria-pressed="${isActive}">`,
      `${INDENT.child}${escapeHtml(label)}`,
      `${INDENT.item}</button>`,
    ].join('\n');
  };

  const buttons = categories.map((category) =>
    renderButton(category.id, category.label, false),
  );

  return [renderButton('all', 'All', true), ...buttons].join('\n\n');
};

/**
 * `autocomplete="off"` stops Firefox restoring the previous choice on reload,
 * when the grid itself starts again from "All".
 *
 * @param {{ id: string, label: string }[]} categories
 * @returns {string} A dropdown with "All categories" and one option per category.
 */
const renderFilterDropdown = (categories) => {
  const options = [{ id: 'all', label: 'All categories' }, ...categories].map(
    ({ id, label }) =>
      `${INDENT.child}<option value="${escapeHtml(id)}">${escapeHtml(label)}</option>`,
  );

  return [
    `${INDENT.item}<select class="filter-select" name="video-category" aria-label="Video category" autocomplete="off" data-filter-select>`,
    ...options,
    `${INDENT.item}</select>`,
  ].join('\n');
};

/**
 * @param {{ id: string, label: string }[]} categories
 * @returns {string} Pills for a few categories, a dropdown for many.
 */
const renderFilters = (categories) => {
  const validCategories = categories.filter((category, index) => {
    if (isFilled(category?.id) && isFilled(category?.label)) {
      return true;
    }

    warnSkipped('category', index, 'missing id or label');
    return false;
  });

  return validCategories.length > MAX_FILTER_PILLS
    ? renderFilterDropdown(validCategories)
    : renderFilterPills(validCategories);
};

/**
 * @param {object[]} videos
 * @param {Set<string>} categoryIds
 * @returns {string} One `.video-card` per video, in list order.
 */
const renderVideos = (videos, categoryIds) => {
  return videos
    .filter((video, index) => {
      if (!isFilled(video?.title) || !isFilled(video?.media?.video)) {
        warnSkipped('video', index, 'missing title or video file');
        return false;
      }

      if (!categoryIds.has(video.category)) {
        console.warn(
          `[sync-content] Video "${video.title}" has unknown category "${video.category}"; it only shows under "All".`,
        );
      }

      return true;
    })
    .map((video) => {
      const subtitle = isFilled(video.subtitle) ? video.subtitle : '';
      const ariaLabel = isFilled(video.ariaLabel)
        ? video.ariaLabel
        : [video.title, subtitle].filter(Boolean).join(' – ');
      const poster = isFilled(video.media.poster)
        ? ` data-poster="${escapeHtml(video.media.poster)}"`
        : '';

      return [
        `${INDENT.item}<article class="video-card" data-category="${escapeHtml(video.category)}">`,
        `${INDENT.child}<video class="portfolio-video" controls muted loop playsinline preload="none" width="${VIDEO_WIDTH}" height="${VIDEO_HEIGHT}"`,
        `${INDENT.grandchild}${poster.trim()} aria-label="${escapeHtml(ariaLabel)}">`,
        `${INDENT.grandchild}<source src="${escapeHtml(video.media.video)}" type="video/mp4" />`,
        `${INDENT.child}</video>`,
        '',
        `${INDENT.child}<div class="video-card__content">`,
        `${INDENT.grandchild}<h3>${escapeHtml(video.title)}</h3>`,
        subtitle ? `${INDENT.grandchild}<p>${escapeHtml(subtitle)}</p>` : null,
        `${INDENT.child}</div>`,
        `${INDENT.item}</article>`,
      ]
        .filter((line) => line !== null)
        .join('\n');
    })
    .join('\n\n');
};

/**
 * @param {object[]} photos
 * @returns {string} One `.photo-card` per photo, in list order.
 */
const renderPhotos = (photos) => {
  return photos
    .filter((photo, index) => {
      if (isFilled(photo?.media?.image)) {
        return true;
      }

      warnSkipped('photo', index, 'missing image file');
      return false;
    })
    .map((photo) => {
      const { image, imageSm, width, widthSm } = photo.media;
      const shape = PHOTO_SHAPES.includes(photo.shape)
        ? photo.shape
        : DEFAULT_PHOTO_SHAPE;
      const hasSrcset =
        isFilled(imageSm) && Number(width) > 0 && Number(widthSm) > 0;
      const srcset = hasSrcset
        ? `\n${INDENT.greatGrandchild}srcset="${escapeHtml(imageSm)} ${Number(widthSm)}w, ${escapeHtml(image)} ${Number(width)}w"`
        : '';

      return [
        `${INDENT.item}<figure class="photo-card photo-card--${shape}">`,
        `${INDENT.child}<button type="button" class="photo-card__trigger" data-lightbox-trigger>`,
        `${INDENT.grandchild}<img src="${escapeHtml(image)}"${srcset}`,
        `${INDENT.greatGrandchild}sizes="${PHOTO_SIZES}" alt="${escapeHtml(photo.alt)}" loading="lazy" decoding="async">`,
        `${INDENT.child}</button>`,
        `${INDENT.item}</figure>`,
      ].join('\n');
    })
    .join('\n\n');
};

/**
 * Replaces everything between `<!-- cms:NAME:start -->` and
 * `<!-- cms:NAME:end -->`, keeping the markers so the script can run again.
 *
 * @param {string} html
 * @param {string} name
 * @param {string} markup
 * @returns {string}
 */
const replaceRegion = (html, name, markup) => {
  const pattern = new RegExp(
    `(<!-- cms:${name}:start -->)[\\s\\S]*?(\\n[ \\t]*<!-- cms:${name}:end -->)`,
  );

  if (!pattern.test(html)) {
    throw new Error(`Marker pair "cms:${name}" not found in index.html`);
  }

  return html.replace(pattern, (match, start, end) => `${start}\n${markup}\n${end}`);
};

/* MAIN */
const categories = readItems('categories.json');
const categoryIds = new Set(categories.map((category) => category?.id));

let html = readFileSync(INDEX_PATH, 'utf8');
html = replaceRegion(html, 'filters', renderFilters(categories));
html = replaceRegion(html, 'videos', renderVideos(readItems('videos.json'), categoryIds));
html = replaceRegion(html, 'photos', renderPhotos(readItems('photos.json')));

writeFileSync(INDEX_PATH, html);
console.log('[sync-content] index.html updated from content/*.json');
