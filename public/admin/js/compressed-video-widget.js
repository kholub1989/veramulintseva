/**
 * "compressed-video" widget: Vera picks a raw phone video, it's compressed
 * in her browser with Mediabunny (WebCodecs, hardware-accelerated) to the
 * site's standard (720px short side, H.264 ~1.5 Mbps, AAC 96k, fast start),
 * and she scrubs to pick the poster frame (406×720 WebP).
 * Value: { video, poster }.
 */
(() => {
  /* CONFIG */
  // Pinned: an unpinned URL could change behavior on any release.
  const MEDIABUNNY_URL = 'https://cdn.jsdelivr.net/npm/mediabunny@1.66.8/dist/bundles/mediabunny.min.mjs';

  const VIDEO_SHORT_SIDE = 720;
  const VIDEO_BITRATE = 1_500_000;
  const AUDIO_BITRATE = 96_000;
  const POSTER_WIDTH = 406;
  const POSTER_HEIGHT = 720;
  const DEFAULT_POSTER_TIME = 1;
  const POSTER_STEP_SECONDS = 0.1;
  // GitHub rejects files over 100 MB; stay well under it.
  const MAX_OUTPUT_BYTES = 50 * 1024 * 1024;

  const { toSlug, encodeImage, getFileField, saveFile, toImmutableMap, readValue, formatBytes } =
    window.cmsMediaTools;

  /* HELPERS */

  /**
   * @param {number} fraction - 0 to 1.
   * @returns {string} e.g. "42%".
   */
  const formatPercent = (fraction) => {
    return `${Math.round(Math.min(Math.max(fraction, 0), 1) * 100)}%`;
  };

  /**
   * @param {string} path - e.g. "/videos/cocobana-running.mp4".
   * @returns {string} e.g. "cocobana-running".
   */
  const baseNameFromPath = (path) => {
    return toSlug(String(path ?? '').split('/').pop());
  };

  /**
   * Compresses a video file to the site's standard.
   *
   * @param {File} file
   * @param {(fraction: number) => void} onProgress
   * @returns {Promise<{ blob: Blob, hasAudio: boolean }>}
   */
  const compressVideo = async (file, onProgress) => {
    if (typeof VideoEncoder === 'undefined') {
      throw new Error('this browser can’t compress video. Please use Chrome, Edge or Safari on a computer');
    }

    const mb = await import(MEDIABUNNY_URL);

    if (!(await mb.canEncodeVideo('avc'))) {
      throw new Error('this browser can’t create MP4 (H.264) video. Please use Chrome or Edge');
    }

    const canEncodeAac = await mb.canEncodeAudio('aac');
    const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file) });
    const target = new mb.BufferTarget();
    const output = new mb.Output({
      format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    });

    const conversion = await mb.Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: async (track) => {
        const width = await track.getDisplayWidth();
        const height = await track.getDisplayHeight();
        const isPortrait = height >= width;
        const size = isPortrait
          ? { width: Math.min(VIDEO_SHORT_SIDE, width) }
          : { height: Math.min(VIDEO_SHORT_SIDE, height) };

        return {
          ...size,
          codec: 'avc',
          quality: new mb.Quality({ bitrate: VIDEO_BITRATE }),
          allowTransformationMetadata: false,
        };
      },
      // Without an AAC encoder (Firefox), phone audio (already AAC) is copied as-is.
      audio: canEncodeAac
        ? { codec: 'aac', quality: new mb.Quality({ bitrate: AUDIO_BITRATE }) }
        : { codec: 'aac' },
    });

    if (!conversion.isValid) {
      const reasons = conversion.discardedTracks.map((entry) => entry.reason).join(', ');
      throw new Error(`this video format isn’t supported (${reasons || 'unknown reason'})`);
    }

    const hasVideo = conversion.utilizedTracks.some((track) => track.type === 'video');

    if (!hasVideo) {
      throw new Error('no playable video track was found in this file');
    }

    conversion.onProgress = onProgress;
    await conversion.execute();

    const blob = new Blob([target.buffer], { type: 'video/mp4' });

    if (blob.size > MAX_OUTPUT_BYTES) {
      throw new Error(`the compressed video is ${formatBytes(blob.size)}, over the 50 MB limit. Please trim it shorter`);
    }

    return {
      blob,
      hasAudio: conversion.utilizedTracks.some((track) => track.type === 'audio'),
    };
  };

  /**
   * Waits until the video has the frame at `time` ready to draw.
   *
   * @param {HTMLVideoElement} video
   * @param {number} time
   * @returns {Promise<void>}
   */
  const seekTo = (video, time) => {
    return new Promise((resolve) => {
      if (Math.abs(video.currentTime - time) < 0.01 && video.readyState >= 2) {
        resolve();
        return;
      }

      video.addEventListener('seeked', () => resolve(), { once: true });
      video.currentTime = time;
    });
  };

  /* CONTROLLERS + HANDLERS */
  const VideoControl = createClass({
    getInitialState() {
      return {
        status: 'idle', // idle | compressing | review | saving | done | error
        message: '',
        progress: 0,
        newVideo: null, // { blob, url, baseName } while reviewing a new upload
        reviewUrl: '',
        // Local copies to show before "Publish" writes the files to the site
        savedPreview: null, // { video, poster } object URLs
        duration: 0,
        posterTime: DEFAULT_POSTER_TIME,
      };
    },

    componentWillUnmount() {
      this.releaseReviewUrl();
      this.releaseSavedPreview();
    },

    releaseReviewUrl() {
      if (this.state.newVideo?.url && this.state.newVideo.url !== this.state.savedPreview?.video) {
        URL.revokeObjectURL(this.state.newVideo.url);
      }
    },

    releaseSavedPreview() {
      const { savedPreview } = this.state;

      if (!savedPreview) {
        return;
      }

      [savedPreview.video, savedPreview.poster]
        .filter((url) => url?.startsWith('blob:'))
        .forEach((url) => URL.revokeObjectURL(url));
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

      if (!file.type.startsWith('video/') && !/\.(mp4|mov|m4v|webm)$/i.test(file.name)) {
        this.setState({ status: 'error', message: 'Please choose a video file (MP4 or MOV).' });
        return;
      }

      this.releaseReviewUrl();
      this.releaseSavedPreview();
      this.setState({ status: 'compressing', progress: 0, message: '', newVideo: null, savedPreview: null });

      try {
        const { blob, hasAudio } = await compressVideo(file, (progress) => {
          this.setState({ progress });
        });
        const url = URL.createObjectURL(blob);

        this.setState({
          status: 'review',
          newVideo: { blob, url, baseName: toSlug(file.name) },
          reviewUrl: url,
          posterTime: DEFAULT_POSTER_TIME,
          message: `Compressed from ${formatBytes(file.size)} to ${formatBytes(blob.size)}${hasAudio ? '' : ' (no audio track found)'}. Pick the poster frame below.`,
        });
      } catch (error) {
        this.setState({
          status: 'error',
          message: `Couldn't compress this video: ${error?.message ?? error}.`,
        });
      }
    },

    handleChangePoster() {
      const video = readValue(this.props.value, 'video');

      if (!video) {
        return;
      }

      this.setState({
        status: 'review',
        newVideo: null,
        reviewUrl: this.props.getAsset(video)?.toString() ?? video,
        posterTime: DEFAULT_POSTER_TIME,
        message: 'Pick the poster frame below.',
      });
    },

    /**
     * @param {Event} event
     * @returns {void}
     */
    handleLoadedMetadata(event) {
      const duration = event.target.duration;

      if (!Number.isFinite(duration) || duration <= 0) {
        return;
      }

      const posterTime = Math.min(this.state.posterTime, duration);
      this.setState({ duration });
      seekTo(event.target, posterTime);
    },

    /**
     * @param {Event} event
     * @returns {void}
     */
    handlePosterTimeChange(event) {
      const posterTime = Number(event.target.value);

      if (!Number.isFinite(posterTime) || !this.reviewVideo) {
        return;
      }

      this.reviewVideo.pause();
      this.setState({ posterTime });
      this.reviewVideo.currentTime = posterTime;
    },

    handleCancel() {
      this.releaseReviewUrl();
      this.setState({ status: 'idle', message: '', newVideo: null, reviewUrl: '' });
    },

    /**
     * Saves the new video (if any) and the chosen poster frame, then
     * updates the field value.
     *
     * @returns {Promise<void>}
     */
    async handleConfirm() {
      const video = this.reviewVideo;

      if (!video) {
        return;
      }

      const { newVideo, posterTime } = this.state;
      this.setState({ status: 'saving', message: 'Saving…' });

      try {
        video.pause();
        await seekTo(video, posterTime);

        const posterBlob = await encodeImage(
          video,
          video.videoWidth,
          video.videoHeight,
          POSTER_WIDTH,
          POSTER_HEIGHT,
        );

        const currentVideo = readValue(this.props.value, 'video');
        const baseName = newVideo?.baseName ?? baseNameFromPath(currentVideo);
        const videoPath = newVideo
          ? await saveFile(this.props, newVideo.blob, baseName, getFileField(this.props, 'video'))
          : currentVideo;
        // A new name for a changed poster avoids overwriting (and browsers caching) the old one.
        const posterName = newVideo ? baseName : `${baseName}-${Date.now().toString(36)}`;
        const posterPath = await saveFile(this.props, posterBlob, posterName, getFileField(this.props, 'poster'));

        this.props.onChange(
          toImmutableMap(this.props, { video: videoPath, poster: posterPath }),
        );
        this.releaseSavedPreview();
        this.setState({
          status: 'done',
          newVideo: null,
          reviewUrl: '',
          savedPreview: {
            video: newVideo ? newVideo.url : this.state.reviewUrl,
            poster: URL.createObjectURL(posterBlob),
          },
          message: 'Ready. Click "Publish" at the top to put it live.',
        });
      } catch (error) {
        this.setState({
          status: 'review',
          message: `Couldn't save: ${error?.message ?? error}.`,
        });
      }
    },

    /* RENDERERS */
    renderCurrent() {
      const video = readValue(this.props.value, 'video');
      const poster = readValue(this.props.value, 'poster');
      const { savedPreview } = this.state;
      const inputId = `${this.props.forID}-file`;
      const isBusy = this.state.status === 'compressing' || this.state.status === 'saving';

      return h(
        'div',
        { className: 'cms-upload__row' },
        video
          ? h('video', {
              className: 'cms-upload__video',
              src: savedPreview?.video ?? this.props.getAsset(video)?.toString() ?? video,
              poster: savedPreview?.poster ?? (poster ? this.props.getAsset(poster)?.toString() ?? poster : undefined),
              controls: true,
              muted: true,
              playsInline: true,
              preload: 'metadata',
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
            accept: 'video/mp4,video/quicktime,video/webm,.mov,.m4v',
            disabled: isBusy,
            onChange: this.handleFileChange,
          }),
          h('label', { className: 'cms-upload__button', htmlFor: inputId }, video ? 'Replace video' : 'Choose video'),
          video
            ? h(
                'button',
                { type: 'button', className: 'cms-upload__button cms-upload__button--secondary', disabled: isBusy, onClick: this.handleChangePoster },
                'Change poster',
              )
            : null,
        ),
      );
    },

    renderCompressing() {
      return h(
        'div',
        { className: 'cms-upload__progress' },
        h('progress', { max: 1, value: this.state.progress }),
        h(
          'p',
          { className: 'cms-upload__status', role: 'status' },
          `Compressing… ${formatPercent(this.state.progress)}. Please keep this tab open.`,
        ),
      );
    },

    renderReview() {
      const { reviewUrl, duration, posterTime, status } = this.state;
      const sliderId = `${this.props.forID}-poster-time`;

      return h(
        'div',
        { className: 'cms-upload__review' },
        h('video', {
          className: 'cms-upload__video',
          ref: (element) => {
            this.reviewVideo = element;
          },
          src: reviewUrl,
          muted: true,
          playsInline: true,
          preload: 'auto',
          crossOrigin: 'anonymous',
          onLoadedMetadata: this.handleLoadedMetadata,
        }),
        h('label', { className: 'cms-upload__label', htmlFor: sliderId }, `Poster frame: ${posterTime.toFixed(1)}s`),
        h('input', {
          className: 'cms-upload__slider',
          id: sliderId,
          type: 'range',
          min: 0,
          max: duration || 0,
          step: POSTER_STEP_SECONDS,
          value: posterTime,
          disabled: !duration || status === 'saving',
          onChange: this.handlePosterTimeChange,
        }),
        h(
          'div',
          { className: 'cms-upload__actions' },
          h(
            'button',
            { type: 'button', className: 'cms-upload__button', disabled: !duration || status === 'saving', onClick: this.handleConfirm },
            this.state.newVideo ? 'Use this video' : 'Use this frame',
          ),
          h(
            'button',
            { type: 'button', className: 'cms-upload__button cms-upload__button--secondary', disabled: status === 'saving', onClick: this.handleCancel },
            'Cancel',
          ),
        ),
      );
    },

    render() {
      const { status, message } = this.state;
      const isReviewing = status === 'review' || status === 'saving';

      return h(
        'div',
        { className: `${this.props.classNameWrapper} cms-upload`, id: this.props.forID },
        status === 'compressing'
          ? this.renderCompressing()
          : isReviewing
            ? this.renderReview()
            : this.renderCurrent(),
        message
          ? h('p', { className: `cms-upload__status cms-upload__status--${status}`, role: 'status' }, message)
          : null,
      );
    },
  });

  const VideoPreview = createClass({
    render() {
      const video = readValue(this.props.value, 'video');
      const poster = readValue(this.props.value, 'poster');

      if (!video) {
        return null;
      }

      return h('video', {
        className: 'cms-preview__media',
        src: this.props.getAsset(video)?.toString() ?? video,
        poster: poster ? this.props.getAsset(poster)?.toString() ?? poster : undefined,
        controls: true,
        muted: true,
        playsInline: true,
        preload: 'metadata',
      });
    },
  });

  CMS.registerWidget('compressed-video', VideoControl, VideoPreview);
})();
