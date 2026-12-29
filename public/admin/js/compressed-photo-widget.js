/**
 * "compressed-photo" widget: Vera picks any photo, and it's resized in her
 * browser to a full (1200px wide) and small (600px wide) WebP, both saved
 * to the field's folder. Value: { image, width, imageSm, widthSm }.
 */
(() => {
  /* CONFIG */
  const FULL_WIDTH = 1200;
  const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

  const { toSlug, encodeImage, getFileField, saveFile, toImmutableMap, readValue, formatBytes } =
    window.cmsMediaTools;

  /* HELPERS */

  /**
   * Resizes the photo to the full and small sizes, never upscaling.
   *
   * @param {File} file
   * @returns {Promise<{ full: Blob, small: Blob, width: number, widthSm: number }>}
   */
  const processPhoto = async (file) => {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

    try {
      const width = Math.min(FULL_WIDTH, bitmap.width);
      const widthSm = Math.round(width / 2);
      const heightFor = (targetWidth) => {
        return Math.round((bitmap.height / bitmap.width) * targetWidth);
      };

      const full = await encodeImage(bitmap, bitmap.width, bitmap.height, width, heightFor(width));
      const small = await encodeImage(bitmap, bitmap.width, bitmap.height, widthSm, heightFor(widthSm));

      return { full, small, width, widthSm };
    } finally {
      bitmap.close();
    }
  };

  /* CONTROLLERS + HANDLERS */
  const PhotoControl = createClass({
    getInitialState() {
      // previewUrl: local copy to show before "Publish" writes the file to the site
      return { status: 'idle', message: '', previewUrl: '' };
    },

    componentWillUnmount() {
      this.releasePreview();
    },

    releasePreview() {
      if (this.state.previewUrl) {
        URL.revokeObjectURL(this.state.previewUrl);
      }
    },

    /**
     * @param {Event} event
     * @returns {Promise<void>}
     */
    async handleFileChange(event) {
      const file = event.target.files?.[0];
      event.target.value = '';

      if (!file) {
        return;
      }

      if (!file.type.startsWith('image/')) {
        this.setState({ status: 'error', message: 'Please choose a photo (JPG, PNG, WebP or HEIC).' });
        return;
      }

      this.setState({ status: 'working', message: 'Resizing photo…' });

      try {
        const { full, small, width, widthSm } = await processPhoto(file);
        const baseName = toSlug(file.name);
        const imageField = getFileField(this.props, 'image');
        const image = await saveFile(this.props, full, baseName, imageField);
        const imageSm = await saveFile(this.props, small, `${baseName}-sm`, getFileField(this.props, 'imageSm'));

        this.props.onChange(
          toImmutableMap(this.props, { image, width, imageSm, widthSm }),
        );
        this.releasePreview();
        this.setState({
          status: 'done',
          previewUrl: URL.createObjectURL(small),
          message: `Ready: ${formatBytes(full.size)} + ${formatBytes(small.size)} (was ${formatBytes(file.size)}). Click "Publish" at the top to put it live.`,
        });
      } catch (error) {
        this.setState({
          status: 'error',
          message: `Couldn't process this photo: ${error?.message ?? error}. Try a JPG or PNG.`,
        });
      }
    },

    /* RENDERERS */
    render() {
      const image = readValue(this.props.value, 'image');
      const { status, message, previewUrl } = this.state;
      const inputId = `${this.props.forID}-file`;

      return h(
        'div',
        { className: `${this.props.classNameWrapper} cms-upload`, id: this.props.forID },
        image
          ? h('img', {
              className: 'cms-upload__photo',
              src: previewUrl || (this.props.getAsset(image)?.toString() ?? image),
              alt: '',
            })
          : null,
        h(
          'div',
          { className: 'cms-upload__actions' },
          // Input before its label so the label can show the input's focus/disabled state.
          h('input', {
            className: 'cms-upload__input',
            id: inputId,
            type: 'file',
            accept: ACCEPTED_TYPES,
            disabled: status === 'working',
            onChange: this.handleFileChange,
          }),
          h(
            'label',
            { className: 'cms-upload__button', htmlFor: inputId },
            image ? 'Replace photo' : 'Choose photo',
          ),
        ),
        message
          ? h(
              'p',
              { className: `cms-upload__status cms-upload__status--${status}`, role: 'status' },
              message,
            )
          : null,
      );
    },
  });

  const PhotoPreview = createClass({
    render() {
      const image = readValue(this.props.value, 'image');

      return image
        ? h('img', { className: 'cms-preview__media', src: this.props.getAsset(image)?.toString() ?? image, alt: '' })
        : null;
    },
  });

  CMS.registerWidget('compressed-photo', PhotoControl, PhotoPreview);
})();
