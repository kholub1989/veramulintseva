import './css/styles.css';
import emailjs from '@emailjs/browser';

// Mobile navigation
const navigationToggle = document.querySelector('.navigation-toggle');
const navigation = document.querySelector('.navigation');
const navigationIconMenu = navigationToggle?.querySelector('.icon-menu');
const navigationIconClose = navigationToggle?.querySelector('.icon-close');

/**
 * Syncs the mobile navigation's open/closed state across the toggle button
 * (aria attributes, icon swap) and the navigation panel itself.
 *
 * @param {boolean} isOpen
 * @returns {void}
 */
const setNavigationState = (isOpen) => {
  navigationToggle?.setAttribute('aria-expanded', String(isOpen));
  navigation?.classList.toggle('is-open', isOpen);

  if (!navigationToggle || !navigationIconMenu || !navigationIconClose) {
    return;
  }

  navigationToggle.setAttribute(
    'aria-label',
    isOpen ? 'Close navigation' : 'Open navigation',
  );

  navigationIconMenu.toggleAttribute('hidden', isOpen);
  navigationIconClose.toggleAttribute('hidden', !isOpen);
};

/**
 * @returns {void}
 */
const closeNavigation = () => {
  setNavigationState(false);
};

navigationToggle?.addEventListener('click', () => {
  const isExpanded =
    navigationToggle.getAttribute('aria-expanded') === 'true';

  setNavigationState(!isExpanded);
});

navigation?.addEventListener('click', (event) => {
  const navigationLink = event.target.closest('a');

  if (navigationLink) {
    closeNavigation();
  }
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
const lightboxCloseButtons = [
  ...(lightbox?.querySelectorAll('[data-lightbox-close]') ?? []),
];
const lightboxPrevButton = lightbox?.querySelector(
  '[data-lightbox-prev]',
);
const lightboxNextButton = lightbox?.querySelector(
  '[data-lightbox-next]',
);

let lightboxIndex = 0;
let lightboxTrigger = null;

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
 * @param {number} index
 * @returns {void}
 */
const openLightbox = (index) => {
  if (!lightbox) {
    return;
  }

  lightboxTrigger = document.activeElement;
  renderLightboxImage(index);
  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  lightboxCloseButtons[0]?.focus();
};

/**
 * @returns {void}
 */
const closeLightbox = () => {
  if (!lightbox) {
    return;
  }

  lightbox.classList.remove('is-open');
  lightbox.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  lightboxTrigger?.focus();
};

/**
 * @returns {boolean}
 */
const isLightboxOpen = () => {
  return Boolean(lightbox?.classList.contains('is-open'));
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
    openLightbox(index);
  });
});

lightboxCloseButtons.forEach((button) => {
  button.addEventListener('click', closeLightbox);
});

lightboxPrevButton?.addEventListener('click', () => {
  showRelativeLightboxImage(-1);
});

lightboxNextButton?.addEventListener('click', () => {
  showRelativeLightboxImage(1);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeNavigation();

    if (isLightboxOpen()) {
      closeLightbox();
    }
  }

  if (isLightboxOpen() && event.key === 'ArrowLeft') {
    showRelativeLightboxImage(-1);
  }

  if (isLightboxOpen() && event.key === 'ArrowRight') {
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

  if (hasMoreVideos) {
    const remainingVideos = matchingCards.length - visibleVideoCount;
    const nextVideoCount = Math.min(
      getVideosPerLoad(),
      remainingVideos,
    );

    loadMoreButton.textContent = `Load ${nextVideoCount} More`;
  } else {
    loadMoreButton.textContent = 'All Videos Loaded';
  }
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

      if (entry.isIntersecting && isVisibleCard) {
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

updateVideoGrid();
updatePhotoGrid();

// Scroll-reveal animation
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) {
        return;
      }

      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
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

// FAQ open/close animation
const prefersReducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
).matches;

document.querySelectorAll('.faq__list details').forEach((details) => {
  const summary = details.querySelector('summary');
  const answerWrapper = details.querySelector('.faq__answer');

  if (!summary || !answerWrapper) {
    return;
  }

  summary.addEventListener('click', (event) => {
    if (!details.open || prefersReducedMotion) {
      return;
    }

    // Closing: let the collapse transition play before the browser
    // hides the content, instead of it vanishing (and the rest of the
    // page jumping) instantly.
    event.preventDefault();
    answerWrapper.classList.remove('is-open');
    answerWrapper.addEventListener(
      'transitionend',
      () => {
        details.open = false;
      },
      { once: true },
    );
  });

  details.addEventListener('toggle', () => {
    if (!details.open) {
      return;
    }

    if (prefersReducedMotion) {
      answerWrapper.classList.add('is-open');
      return;
    }

    // Opening: the content just became rendered (collapsed, per the
    // default CSS state). Wait a couple of frames so that collapsed
    // state actually paints before expanding — otherwise there's
    // nothing for the transition to animate from.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        answerWrapper.classList.add('is-open');
      });
    });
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

const CONTACT_MESSAGE_MIN_LENGTH = 2;
const CONTACT_MESSAGE_MAX_LENGTH = 2000;

emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });

const contactForm = document.querySelector('#contact-form');
const contactFormStatus = contactForm?.querySelector(
  '[data-contact-form-status]',
);
const contactFormSubmit = contactForm?.querySelector(
  '.contact-form__submit',
);

/**
 * Shows the contact form's status message with a fade-in, or fades out and
 * removes the current one from the layout when called with an empty message.
 *
 * @param {string} message
 * @param {boolean} isError
 * @returns {void}
 */
const setContactFormStatus = (message, isError) => {
  if (!contactFormStatus) {
    return;
  }

  if (!message) {
    contactFormStatus.classList.remove('is-visible');
    contactFormStatus.addEventListener(
      'transitionend',
      () => {
        if (!contactFormStatus.classList.contains('is-visible')) {
          contactFormStatus.hidden = true;
        }
      },
      { once: true },
    );
    return;
  }

  contactFormStatus.textContent = message;
  contactFormStatus.classList.toggle('is-error', isError);
  contactFormStatus.hidden = false;

  // Wait a frame so the hidden state actually paints before fading in,
  // otherwise there's nothing for the transition to animate from.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      contactFormStatus.classList.add('is-visible');
    });
  });
};

/**
 * Validates the contact form's fields, surfacing a clear message in the
 * status region rather than relying on browser-default validation alone.
 *
 * @param {HTMLFormElement} form
 * @returns {string|null} An error message, or null if the form is valid.
 */
const getContactFormError = (form) => {
  const name = form.elements.name.value.trim();
  const email = form.elements.email.value.trim();
  const message = form.elements.message.value.trim();

  if (!name) {
    return 'Please enter your name.';
  }

  if (!email || !form.elements.email.checkValidity()) {
    return 'Please enter a valid email address.';
  }

  if (message.length < CONTACT_MESSAGE_MIN_LENGTH) {
    return 'Please enter a message.';
  }

  if (message.length > CONTACT_MESSAGE_MAX_LENGTH) {
    return `Please keep your message under ${CONTACT_MESSAGE_MAX_LENGTH} characters.`;
  }

  return null;
};

contactForm?.addEventListener('input', () => {
  if (contactFormStatus?.classList.contains('is-error')) {
    setContactFormStatus('', false);
  }
});

contactForm?.addEventListener('submit', (event) => {
  event.preventDefault();

  const validationError = getContactFormError(contactForm);

  if (validationError) {
    setContactFormStatus(validationError, true);
    return;
  }

  if (contactFormSubmit) {
    contactFormSubmit.disabled = true;
  }

  setContactFormStatus('Sending...', false);

  emailjs
    .sendForm(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, contactForm)
    .then(() => {
      setContactFormStatus("Thanks! I'll get back to you soon.", false);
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
