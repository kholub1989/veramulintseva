import './css/styles.css';
import emailjs from '@emailjs/browser';

const reducedMotionQuery = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
);

// Color scheme. The color-scheme meta tag holds the current choice and CSS reads
// it; an inline script in index.html applies the saved one before first paint.
const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';
// Same values as --color-background in styles.css
const TOOLBAR_COLORS = { light: '#f8f5f1', dark: '#1a1715' };

const darkSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const toolbarColorMetas = document.querySelectorAll('meta[name="theme-color"]');

/**
 * @param {string|null|undefined} value
 * @returns {'light'|'dark'|null} The value if it's a forced scheme, or null to
 *   follow the system.
 */
const parseColorScheme = (value) => {
  return value === 'light' || value === 'dark' ? value : null;
};

/**
 * @param {'light'|'dark'|null} scheme - Forced scheme, or null to follow the
 *   system.
 * @returns {void}
 */
const applyColorScheme = (scheme) => {
  if (colorSchemeMeta) {
    colorSchemeMeta.content = scheme ?? 'light dark';
  }

  toolbarColorMetas.forEach((meta) => {
    const systemScheme = meta.media.includes('dark') ? 'dark' : 'light';

    meta.content = TOOLBAR_COLORS[scheme ?? systemScheme];
  });
};

/**
 * Switches to the opposite of what is on screen. A choice that matches the
 * system isn't saved, so the site follows the system again.
 *
 * @returns {void}
 */
const toggleColorScheme = () => {
  const systemScheme = darkSchemeQuery.matches ? 'dark' : 'light';
  const shownScheme = parseColorScheme(colorSchemeMeta?.content) ?? systemScheme;
  const nextScheme = shownScheme === 'dark' ? 'light' : 'dark';
  const forcedScheme = nextScheme === systemScheme ? null : nextScheme;

  applyColorScheme(forcedScheme);

  try {
    if (forcedScheme) {
      localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, forcedScheme);
    } else {
      localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
    }
  } catch {
    // Storage is blocked: the choice lasts until the page is closed
  }
};

applyColorScheme(parseColorScheme(colorSchemeMeta?.content));

document
  .querySelector('[data-theme-toggle]')
  ?.addEventListener('click', toggleColorScheme);

// Keeps other open tabs in sync (the key is null when storage is cleared)
window.addEventListener('storage', ({ key, newValue }) => {
  if (key === COLOR_SCHEME_STORAGE_KEY || key === null) {
    applyColorScheme(parseColorScheme(newValue));
  }
});

// Mobile navigation (opening, Esc and click-outside are native popover behavior)
const navigation = document.querySelector('.navigation');
const navigationLinks = [
  ...(navigation?.querySelectorAll('.navigation-link') ?? []),
];

/**
 * @returns {void}
 */
const closeNavigation = () => {
  if (navigation?.matches(':popover-open')) {
    navigation.hidePopover();
  }
};

navigation?.addEventListener('click', (event) => {
  if (event.target.closest('a')) {
    closeNavigation();
  }
});

// Above this width the same links show inline in the header
window
  .matchMedia('(min-width: 681px)')
  .addEventListener('change', closeNavigation);

// Current section in the navigation
const sectionLinks = new Map();

/**
 * Marks one navigation link as the section being read.
 *
 * @param {HTMLElement|undefined} currentLink
 * @returns {void}
 */
const setCurrentLink = (currentLink) => {
  navigationLinks.forEach((link) => {
    if (link === currentLink) {
      link.setAttribute('aria-current', 'true');
    } else {
      link.removeAttribute('aria-current');
    }
  });
};

// The root margin leaves a line across the middle of the screen: whichever
// section crosses it is current.
const sectionObserver = new IntersectionObserver(
  (entries) => {
    entries
      .filter((entry) => entry.isIntersecting)
      .forEach((entry) => setCurrentLink(sectionLinks.get(entry.target)));
  },
  { rootMargin: '-50% 0px -50% 0px' },
);

// Sections without their own link (photos, FAQ...) belong to the one above
let sectionLink = navigationLinks[0];

document.querySelectorAll('main > section').forEach((section) => {
  sectionLink =
    navigationLinks.find((link) => link.hash === `#${section.id}`) ??
    sectionLink;
  sectionLinks.set(section, sectionLink);
  sectionObserver.observe(section);
});

// Photo grid lightbox
const lightboxTriggers = [
  ...document.querySelectorAll('[data-lightbox-trigger]'),
];
const lightboxEntries = lightboxTriggers.map((trigger) => {
  const image = trigger.querySelector('img');

  return { src: image.src, alt: image.alt };
});

const lightbox = document.querySelector('#photo-lightbox');
const lightboxImage = lightbox?.querySelector('.lightbox__image');
const lightboxPrevButton = lightbox?.querySelector(
  '[data-lightbox-prev]',
);
const lightboxNextButton = lightbox?.querySelector(
  '[data-lightbox-next]',
);

let lightboxIndex = 0;

/**
 * @param {number} index
 * @returns {void}
 */
const renderLightboxImage = (index) => {
  const entry = lightboxEntries[index];

  if (!lightboxImage || !entry) {
    return;
  }

  lightboxIndex = index;
  lightboxImage.src = entry.src;
  lightboxImage.alt = entry.alt;
};

/**
 * Steps through the photos currently shown in the grid, skipping the ones
 * still behind "Load More".
 *
 * @param {number} delta
 * @returns {void}
 */
const showRelativeLightboxImage = (delta) => {
  const shownIndexes = [...lightboxTriggers.keys()].filter((index) => {
    return !lightboxTriggers[index].closest('.photo-card')?.hidden;
  });
  const position = shownIndexes.indexOf(lightboxIndex);
  const nextPosition =
    (position + delta + shownIndexes.length) % shownIndexes.length;

  renderLightboxImage(shownIndexes[nextPosition]);
};

lightboxTriggers.forEach((trigger, index) => {
  trigger.addEventListener('click', () => {
    renderLightboxImage(index);
    lightbox?.showModal();
  });
});

// Safari has no `closedby` yet, so close on backdrop clicks by hand there
if (lightbox && !('closedBy' in HTMLDialogElement.prototype)) {
  lightbox.addEventListener('click', ({ target, clientX, clientY }) => {
    const { left, right, top, bottom } = lightbox.getBoundingClientRect();
    const isInside =
      clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;

    if (target === lightbox && !isInside) {
      lightbox.close();
    }
  });
}

lightboxPrevButton?.addEventListener('click', () => {
  showRelativeLightboxImage(-1);
});

lightboxNextButton?.addEventListener('click', () => {
  showRelativeLightboxImage(1);
});

document.addEventListener('keydown', (event) => {
  if (!lightbox?.open) {
    return;
  }

  if (event.key === 'ArrowLeft') {
    showRelativeLightboxImage(-1);
  }

  if (event.key === 'ArrowRight') {
    showRelativeLightboxImage(1);
  }
});

// Video filtering and pagination
// The build renders either pills or a dropdown, depending on category count
const filterButtons = [...document.querySelectorAll('.filter-button')];
const filterSelect = document.querySelector('[data-filter-select]');
const videoCards = [...document.querySelectorAll('.video-card')];
const loadMoreButton = document.querySelector('[data-load-more-videos]');

const desktopMediaQuery = window.matchMedia('(min-width: 901px)');

const INITIAL_VISIBLE_DESKTOP = 8;
const INITIAL_VISIBLE_TABLET_MOBILE = 4;

const VIDEOS_PER_LOAD_DESKTOP = 4;
const VIDEOS_PER_LOAD_TABLET_MOBILE = 2;

let activeCategory = 'all';

/**
 * @returns {number} How many matching video cards should be visible before
 *   any "Load More" clicks, based on the current viewport.
 */
const getInitialVisibleCount = () => {
  return desktopMediaQuery.matches
    ? INITIAL_VISIBLE_DESKTOP
    : INITIAL_VISIBLE_TABLET_MOBILE;
};

/**
 * @returns {number} How many additional video cards each "Load More" click
 *   reveals, based on the current viewport.
 */
const getVideosPerLoad = () => {
  return desktopMediaQuery.matches
    ? VIDEOS_PER_LOAD_DESKTOP
    : VIDEOS_PER_LOAD_TABLET_MOBILE;
};

let visibleVideoCount = getInitialVisibleCount();

/**
 * @returns {HTMLElement[]} Video cards matching the active category filter.
 */
const getMatchingVideoCards = () => {
  return videoCards.filter((card) => {
    return (
      activeCategory === 'all' ||
      card.dataset.category === activeCategory
    );
  });
};

/**
 * Upgrades a video card's `<video>` from `preload="none"` to
 * `preload="metadata"` and applies its poster, so it's ready to autoplay
 * once scrolled into view. No-ops if already preloaded.
 *
 * @param {HTMLElement} card
 * @returns {void}
 */
const preloadVideo = (card) => {
  const video = card.querySelector('.portfolio-video');

  if (!video || video.preload !== 'none') {
    return;
  }

  const posterUrl = video.dataset.poster;

  if (posterUrl) {
    video.poster = posterUrl;
  }

  video.preload = 'metadata';
  video.load();
};

/**
 * Shows/hides video cards based on the active category and current
 * pagination limit, and updates the "Load More" button's label/disabled
 * state.
 *
 * @param {boolean} [preloadNewlyShown] - Eagerly preload cards that become
 *   shown, for user-initiated reveals (filter switch, "Load More", viewport
 *   breakpoint change) where the new cards are right where the user is
 *   already looking. Left `false` for the initial page-load render, so
 *   off-screen cards wait for `preloadObserver` instead of all preloading
 *   at once regardless of position.
 * @returns {void}
 */
const updateVideoGrid = (preloadNewlyShown = false) => {
  const matchingCards = getMatchingVideoCards();

  videoCards.forEach((card) => {
    const matchingIndex = matchingCards.indexOf(card);
    const matchesCategory = matchingIndex !== -1;
    const isWithinVisibleLimit = matchingIndex < visibleVideoCount;
    const shouldShow = matchesCategory && isWithinVisibleLimit;

    card.hidden = !shouldShow;

    if (shouldShow && preloadNewlyShown) {
      preloadVideo(card);
    } else if (!shouldShow) {
      card.querySelector('.portfolio-video')?.pause();
    }
  });

  if (!loadMoreButton) {
    return;
  }

  const hasMoreVideos = visibleVideoCount < matchingCards.length;

  loadMoreButton.disabled = !hasMoreVideos;
  loadMoreButton.classList.toggle('is-disabled', !hasMoreVideos);

  loadMoreButton.textContent = hasMoreVideos
    ? 'Load More'
    : 'All Videos Loaded';
};

/**
 * Shows one category from its first page of videos.
 *
 * @param {string} [category] - Category id, or `all`.
 * @returns {void}
 */
const setActiveCategory = (category = 'all') => {
  activeCategory = category;
  visibleVideoCount = getInitialVisibleCount();
  updateVideoGrid(true);
};

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    filterButtons.forEach((currentButton) => {
      const isActive = currentButton === button;

      currentButton.classList.toggle('is-active', isActive);
      currentButton.setAttribute(
        'aria-pressed',
        String(isActive),
      );
    });

    setActiveCategory(button.dataset.filter);
  });
});

filterSelect?.addEventListener('change', () => {
  setActiveCategory(filterSelect.value);
});

/**
 * Fades in a card revealed by a "Load More" button.
 *
 * @param {HTMLElement} card
 * @returns {void}
 */
const animateCardEntrance = (card) => {
  card.classList.add('card--enter');
  card.addEventListener(
    'animationend',
    () => card.classList.remove('card--enter'),
    { once: true },
  );
};

loadMoreButton?.addEventListener('click', () => {
  const matchingCards = getMatchingVideoCards();
  const previousVisibleCount = visibleVideoCount;

  visibleVideoCount += getVideosPerLoad();
  updateVideoGrid(true);

  matchingCards
    .slice(previousVisibleCount, visibleVideoCount)
    .forEach(animateCardEntrance);
});

/**
 * Resets pagination to the viewport's initial visible count when crossing
 * the desktop breakpoint, so the grid doesn't get stuck showing a
 * tablet/mobile-sized page on desktop (or vice versa).
 *
 * @returns {void}
 */
const handleViewportChange = () => {
  visibleVideoCount = getInitialVisibleCount();
  updateVideoGrid(true);
};

desktopMediaQuery.addEventListener(
  'change',
  handleViewportChange,
);

// Photo pagination
const photoCards = [...document.querySelectorAll('.photo-card')];
const photoLoadMore = document.querySelector('[data-photo-load-more]');
const photoLoadMoreButton = photoLoadMore?.querySelector('button');

const PHOTOS_INITIAL_VISIBLE = 9;
const PHOTOS_PER_LOAD_DESKTOP = 6;
const PHOTOS_PER_LOAD_TABLET_MOBILE = 4;

let visiblePhotoCount = PHOTOS_INITIAL_VISIBLE;

/**
 * @returns {number} How many photos the next "Load More" click reveals.
 */
const getNextPhotoCount = () => {
  const photosPerLoad = desktopMediaQuery.matches
    ? PHOTOS_PER_LOAD_DESKTOP
    : PHOTOS_PER_LOAD_TABLET_MOBILE;

  return Math.min(photosPerLoad, photoCards.length - visiblePhotoCount);
};

/**
 * Shows photos up to the current limit and updates the "Load More" button,
 * which stays hidden when every photo fits in the first view.
 *
 * @returns {void}
 */
const updatePhotoGrid = () => {
  if (!photoLoadMore || !photoLoadMoreButton) {
    return;
  }

  photoCards.forEach((card, index) => {
    card.hidden = index >= visiblePhotoCount;
  });

  const hasMorePhotos = visiblePhotoCount < photoCards.length;

  photoLoadMore.hidden = photoCards.length <= PHOTOS_INITIAL_VISIBLE;
  photoLoadMoreButton.disabled = !hasMorePhotos;
  photoLoadMoreButton.textContent = hasMorePhotos
    ? 'Load More'
    : 'All Photos Loaded';
};

photoLoadMoreButton?.addEventListener('click', () => {
  const previousVisibleCount = visiblePhotoCount;

  visiblePhotoCount += getNextPhotoCount();
  updatePhotoGrid();

  const newCards = photoCards.slice(previousVisibleCount, visiblePhotoCount);

  newCards.forEach(animateCardEntrance);

  // Keeps keyboard users in place: the button is disabled after the last batch
  newCards[0]
    ?.querySelector('.photo-card__trigger')
    ?.focus({ preventScroll: true });
});

// Video loading and viewport playback
const portfolioVideos = document.querySelectorAll(
  '.portfolio-video',
);

const videoObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      const video = entry.target;
      const card = video.closest('.video-card');
      const isVisibleCard = card && !card.hidden;

      if (
        entry.isIntersecting &&
        isVisibleCard &&
        !reducedMotionQuery.matches
      ) {
        video.play().catch(() => {
          // Muted autoplay can still be blocked by browser settings.
        });
      } else {
        video.pause();
      }
    });
  },
  {
    threshold: 0.5,
  },
);

/**
 * Preloads a video once it scrolls near the viewport, instead of every
 * currently-paginated card preloading at page load regardless of position.
 */
const preloadObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      const video = entry.target;
      const card = video.closest('.video-card');

      if (!entry.isIntersecting || card?.hidden) {
        return;
      }

      preloadVideo(card);
      preloadObserver.unobserve(video);
    });
  },
  {
    rootMargin: '800px 0px',
    threshold: 0,
  },
);

portfolioVideos.forEach((video) => {
  videoObserver.observe(video);
  preloadObserver.observe(video);
});

reducedMotionQuery.addEventListener('change', ({ matches }) => {
  if (matches) {
    portfolioVideos.forEach((video) => video.pause());
  }
});

updateVideoGrid();
updatePhotoGrid();

// Brand carousel pause control
const brandCarousel = document.querySelector('.brand-carousel');
const carouselToggle = document.querySelector('[data-carousel-toggle]');

carouselToggle?.addEventListener('click', () => {
  const isPaused = brandCarousel?.classList.toggle('is-paused');

  carouselToggle.setAttribute(
    'aria-label',
    isPaused ? 'Play brand logos' : 'Pause brand logos',
  );
});

// Scroll-reveal animation. Only content still below the screen is hidden, so
// nothing that was already painted disappears.
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach(({ target, isIntersecting, boundingClientRect }) => {
      if (!isIntersecting && boundingClientRect.top >= window.innerHeight) {
        target.classList.add('is-waiting');
        return;
      }

      if (isIntersecting || !target.classList.contains('is-waiting')) {
        target.classList.remove('is-waiting');
        revealObserver.unobserve(target);
      }
    });
  },
  {
    rootMargin: '0px 0px -10% 0px',
    threshold: 0.15,
  },
);

document.querySelectorAll('.reveal').forEach((element) => {
  revealObserver.observe(element);
});

// FAQ closing animation. CSS animates the answer, but Safari removes it as soon
// as `open` is gone, so keep it open until the collapse has finished.
// Matches the `::details-content` transition in styles.css, which fires no
// `transitionend` event to wait for.
const FAQ_CLOSE_DURATION_MS = 350;

document.querySelectorAll('.faq__list details').forEach((details) => {
  let closeTimer;

  details.querySelector('summary')?.addEventListener('click', (event) => {
    if (!details.open || reducedMotionQuery.matches) {
      return;
    }

    event.preventDefault();
    clearTimeout(closeTimer);

    // Toggled, so a second click while closing opens it again
    if (details.classList.toggle('is-closing')) {
      closeTimer = setTimeout(() => {
        details.open = false;
        details.classList.remove('is-closing');
      }, FAQ_CLOSE_DURATION_MS);
    }
  });
});

// Footer year
const currentYear = document.querySelector(
  '[data-current-year]',
);

if (currentYear) {
  currentYear.textContent = String(
    new Date().getFullYear(),
  );
}

// Contact form (EmailJS)
const EMAILJS_SERVICE_ID = 'service_0hjj12p';
const EMAILJS_TEMPLATE_ID = 'template_cvhwwqh';
const EMAILJS_PUBLIC_KEY = 'CQkkwIb2nnw4RgLI1';

emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });

const contactForm = document.querySelector('#contact-form');
const contactFormStatus = contactForm?.querySelector(
  '[data-contact-form-status]',
);
const contactFormSubmit = contactForm?.querySelector(
  '.contact-form__submit',
);

const contactFormTrap = contactForm?.querySelector(
  '[data-contact-form-trap]',
);

const CONTACT_FORM_SUCCESS_MESSAGE = "Thanks! I'll get back to you soon.";

const contactFormFields = [
  ...(contactForm?.querySelectorAll('[data-error]') ?? []),
];

/**
 * Shows the contact form's status message, or collapses it when empty.
 *
 * @param {string} message
 * @param {boolean} [isError]
 * @returns {void}
 */
const setContactFormStatus = (message, isError = false) => {
  if (!contactFormStatus) {
    return;
  }

  contactFormStatus.textContent = message;
  contactFormStatus.classList.toggle('is-error', isError);
  contactFormStatus.classList.toggle('is-visible', Boolean(message));
};

/**
 * Tells screen readers about the error that CSS shows with `:user-invalid`.
 * The message is linked only while visible, because `aria-describedby` reads
 * hidden text too.
 *
 * @param {HTMLInputElement|HTMLTextAreaElement} field
 * @returns {void}
 */
const syncFieldError = (field) => {
  const isInvalid = field.matches(':user-invalid');

  field.setAttribute('aria-invalid', String(isInvalid));

  if (isInvalid) {
    field.setAttribute('aria-describedby', field.dataset.error);
  } else {
    field.removeAttribute('aria-describedby');
  }
};

contactFormFields.forEach((field) => {
  syncFieldError(field);

  field.addEventListener('blur', () => syncFieldError(field));
  field.addEventListener('input', () => {
    // `required` and `minlength` accept spaces, so treat those as empty
    const isBlank = field.value !== '' && field.value.trim() === '';

    field.setCustomValidity(isBlank ? 'Please fill in this field.' : '');
    syncFieldError(field);
  });
});

contactForm?.addEventListener('input', () => {
  if (contactFormStatus?.classList.contains('is-error')) {
    setContactFormStatus('');
  }
});

// `:user-invalid` clears only after the reset event
contactForm?.addEventListener('reset', () => {
  setTimeout(() => contactFormFields.forEach(syncFieldError));
});

contactForm?.addEventListener('submit', (event) => {
  event.preventDefault();

  if (!contactForm.checkValidity()) {
    contactFormFields.forEach(syncFieldError);
    contactFormFields.find((field) => !field.validity.valid)?.focus();
    return;
  }

  // Only bots fill in the hidden field: show success, so they don't try again
  if (contactFormTrap?.value) {
    setContactFormStatus(CONTACT_FORM_SUCCESS_MESSAGE);
    contactForm.reset();
    return;
  }

  if (contactFormSubmit) {
    contactFormSubmit.disabled = true;
  }

  setContactFormStatus('Sending...');

  emailjs
    .sendForm(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, contactForm)
    .then(() => {
      setContactFormStatus(CONTACT_FORM_SUCCESS_MESSAGE);
      contactForm.reset();
    })
    .catch(() => {
      setContactFormStatus(
        'Something went wrong. Please try again or email me directly.',
        true,
      );
    })
    .finally(() => {
      if (contactFormSubmit) {
        contactFormSubmit.disabled = false;
      }
    });
});
