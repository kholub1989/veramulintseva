/**
 * Shared helpers for the CMS upload widgets: file naming, canvas image
 * encoding, and saving processed files through Decap so they're committed
 * together with the entry when Vera clicks "Save".
 * Plain script (no bundler in /admin): exposes `window.cmsMediaTools`.
 */
(() => {
  /* CONFIG */
  const IMAGE_QUALITY = 0.8;
  const FALLBACK_IMAGE_TYPE = 'image/jpeg';
  const PREFERRED_IMAGE_TYPE = 'image/webp';
  const EXTENSIONS = {
    'image/webp': 'webp',
    'image/jpeg': 'jpg',
    'video/mp4': 'mp4',
  };

  /* HELPERS */

  /**
   * Turns a file name like "IMG_1234 Final.MOV" into "img-1234-final".
   *
   * @param {string} fileName
   * @returns {string} A lowercase, URL-safe base name (never empty).
   */
  const toSlug = (fileName) => {
    const baseName = String(fileName ?? '').replace(/\.[^.]+$/, '');
    const slug = baseName
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return slug || `upload-${Date.now().toString(36)}`;
  };

  /**
   * @param {string} mimeType
   * @returns {string} File extension without the dot.
   */
  const getExtension = (mimeType) => {
    return EXTENSIONS[mimeType] ?? 'bin';
  };

  /**
   * @param {HTMLCanvasElement} canvas
   * @param {string} type
   * @param {number} quality
   * @returns {Promise<Blob|null>}
   */
  const canvasToBlob = (canvas, type, quality) => {
    return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  };

  /**
   * Draws `source` into a `width`×`height` canvas, cropping to fill it
   * (like CSS `object-fit: cover`), and encodes it as WebP. Browsers that
   * can't encode WebP (older Safari) get JPEG instead.
   *
   * @param {CanvasImageSource} source
   * @param {number} sourceWidth
   * @param {number} sourceHeight
   * @param {number} width
   * @param {number} height
   * @returns {Promise<Blob>}
   */
  const encodeImage = async (source, sourceWidth, sourceHeight, width, height) => {
    if (!sourceWidth || !sourceHeight || !width || !height) {
      throw new Error('The image has no size.');
    }

    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    const cropWidth = width / scale;
    const cropHeight = height / scale;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      source,
      (sourceWidth - cropWidth) / 2,
      (sourceHeight - cropHeight) / 2,
      cropWidth,
      cropHeight,
      0,
      0,
      width,
      height,
    );

    const webp = await canvasToBlob(canvas, PREFERRED_IMAGE_TYPE, IMAGE_QUALITY);

    if (webp?.type === PREFERRED_IMAGE_TYPE) {
      return webp;
    }

    const jpeg = await canvasToBlob(canvas, FALLBACK_IMAGE_TYPE, IMAGE_QUALITY);

    if (!jpeg) {
      throw new Error('This browser could not convert the image.');
    }

    return jpeg;
  };

  /**
   * Returns the sub-field config named `name` from the widget's `fields`
   * in config.yml. Its `media_folder` / `public_folder` say where that file
   * is saved.
   *
   * @param {object} props - The widget's props from Decap.
   * @param {string} name
   * @returns {object} Immutable field config.
   */
  const getFileField = (props, name) => {
    const fileField = props.field
      .get('fields')
      ?.find((field) => field.get('name') === name);

    if (!fileField?.get('media_folder') || !fileField.get('public_folder')) {
      throw new Error(`config.yml is missing media_folder/public_folder for "${name}".`);
    }

    return fileField;
  };

  /**
   * Saves a processed file into the entry's draft media. Decap commits it
   * together with the entry when Vera clicks "Publish".
   *
   * `fileField` must be the exact object from Decap's config (from
   * `getFileField`): Decap finds the folder by object identity, so a copy
   * silently falls back to the default uploads folder.
   *
   * @param {object} props - The widget's props from Decap.
   * @param {Blob} blob
   * @param {string} baseName - Name without extension, already slugged.
   * @param {object} fileField - Immutable field config with the folders.
   * @returns {Promise<string>} The public path to store, e.g. "/videos/x.mp4".
   */
  const saveFile = async (props, blob, baseName, fileField) => {
    if (typeof props?.onPersistMedia !== 'function') {
      throw new Error('Decap media saving is unavailable.');
    }

    const fileName = `${baseName}.${getExtension(blob.type)}`;
    const file = new File([blob], fileName, { type: blob.type });

    await props.onPersistMedia(file, { field: fileField });

    return `${fileField.get('public_folder').replace(/\/$/, '')}/${fileName}`;
  };

  /**
   * Decap stores object values as Immutable maps but doesn't expose
   * Immutable globally; an emptied copy of the field's own map is one.
   *
   * @param {object} props
   * @param {object} data
   * @returns {object} Immutable Map.
   */
  const toImmutableMap = (props, data) => {
    return props.field.clear().merge(data);
  };

  /**
   * @param {unknown} value - Immutable Map, plain object, or empty.
   * @param {string} key
   * @returns {*}
   */
  const readValue = (value, key) => {
    if (!value) {
      return undefined;
    }

    return typeof value.get === 'function' ? value.get(key) : value[key];
  };

  /**
   * @param {number} bytes
   * @returns {string} e.g. "4.7 MB".
   */
  const formatBytes = (bytes) => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return '0 KB';
    }

    return bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.round(bytes / 1024)} KB`;
  };

  CMS.registerPreviewStyle('/admin/admin.css');

  window.cmsMediaTools = {
    toSlug,
    encodeImage,
    getFileField,
    saveFile,
    toImmutableMap,
    readValue,
    formatBytes,
  };
})();
