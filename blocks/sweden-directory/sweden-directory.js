/* ==========================================
   SWEDEN DIRECTORY BLOCK
   Workshop 4 - EDS Spreadsheet Integration
   JSON + Placeholders + Pagination
========================================== */

const PAGE_SIZE = 20;

/* ==========================================
   LOAD PLACEHOLDERS
========================================== */

async function loadPlaceholders() {
  const response = await fetch('/placeholders.json');

  if (!response.ok) {
    throw new Error(
      `Unable to load placeholders: ${response.status}`,
    );
  }

  const json = await response.json();

  if (!Array.isArray(json.data)) {
    throw new Error('Invalid placeholders JSON format');
  }

  return Object.fromEntries(
    json.data
      .filter((item) => item.Key || item.key)
      .map((item) => [
        String(item.Key || item.key).trim(),
        String(item.Text ?? item.text ?? '').trim(),
      ]),
  );
}

/* ==========================================
   DECORATE BLOCK
========================================== */

export default async function decorate(block) {
  const sourceLink = block.querySelector('a[href]');

  // Spreadsheet JSON URL
  const jsonPath = sourceLink
    ? sourceLink.href
    : '/sweden-travel-data.json';

  let currentPage = 1;
  let totalPages = 1;
  let requestId = 0;

  /* ==========================================
     LOAD PLACEHOLDERS FIRST
  ========================================== */

  let placeholders = {};

  try {
    placeholders = await loadPlaceholders();

    console.log('Placeholders loaded:', placeholders);
  } catch (error) {
    console.warn(
      'Unable to load placeholders. Using default labels.',
      error,
    );
  }

  // Return placeholder text or fallback
  const getText = (key, fallback) => placeholders[key] || fallback;

  /* ==========================================
     CREATE BLOCK STRUCTURE
  ========================================== */

  block.innerHTML = `
    <div class="sweden-directory-container">

      <div class="directory-header">
        <h2></h2>
        <p></p>
      </div>

      <div
        class="directory-status"
        role="status"
        aria-live="polite">
      </div>

      <div class="directory-grid"></div>

      <nav
        class="directory-pagination"
        aria-label="Destination pages">
      </nav>

    </div>
  `;

  const headerTitle = block.querySelector(
    '.directory-header h2',
  );

  const headerDescription = block.querySelector(
    '.directory-header p',
  );

  const grid = block.querySelector('.directory-grid');

  const pagination = block.querySelector(
    '.directory-pagination',
  );

  const status = block.querySelector('.directory-status');

  /* ==========================================
     APPLY PLACEHOLDER TEXT
  ========================================== */

  headerTitle.textContent = getText(
    'directory-title',
    'Explore Sweden',
  );

  headerDescription.textContent = getText(
    'directory-description',
    'Discover beautiful destinations, cultural attractions, and unforgettable experiences.',
  );

  /* ==========================================
     CREATE HTML ELEMENT HELPER
  ========================================== */

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined) {
      element.textContent = text;
    }

    return element;
  }

  /* ==========================================
     CREATE DESTINATION CARD
  ========================================== */

  function createCard(destination) {
    const card = createElement(
      'article',
      'destination-card',
    );

    /* Destination Image */

    if (destination.image) {
      const imageWrapper = createElement(
        'div',
        'destination-image',
      );

      const image = document.createElement('img');

      image.src = String(destination.image).trim();

      image.alt = destination.name || 'Sweden destination';

      image.loading = 'lazy';

      image.addEventListener('error', () => {
        console.error(
          'Failed to load destination image:',
          destination.name,
          image.src,
        );
      });

      imageWrapper.append(image);

      card.append(imageWrapper);
    }

    /* Destination Content */

    const content = createElement(
      'div',
      'destination-content',
    );

    /* Category */

    const category = createElement(
      'span',
      'destination-category',
      destination.category || 'Destination',
    );

    /* Title */

    const title = createElement(
      'h3',
      'destination-title',
      destination.name || 'Untitled destination',
    );

    /* Region */

    const region = createElement(
      'p',
      'destination-region',
      destination.region || '',
    );

    /* Description */

    const description = createElement(
      'p',
      'destination-description',
      destination.description || '',
    );

    content.append(
      category,
      title,
      region,
      description,
    );

    /* CTA Button */

    if (destination.link) {
      const link = createElement(
        'a',
        'destination-link',
        `${getText(
          'explore-destination',
          'Explore Destination',
        )} →`,
      );

      link.href = destination.link;

      content.append(link);
    }

    card.append(content);

    return card;
  }

  /* ==========================================
     CREATE PAGINATION BUTTON
  ========================================== */

  function createPageButton(label, page, disabled = false) {
    const button = document.createElement('button');

    button.type = 'button';

    button.textContent = label;

    button.disabled = disabled;

    if (page === currentPage && !disabled) {
      button.classList.add('active');

      button.setAttribute(
        'aria-current',
        'page',
      );
    }

    button.addEventListener('click', () => {
      if (
        !button.disabled
        && page !== currentPage
      ) {
        loadPage(page);
      }
    });

    return button;
  }

  /* ==========================================
     RENDER PAGINATION
  ========================================== */

  function renderPagination() {
    pagination.replaceChildren();

    if (totalPages <= 1) {
      return;
    }

    /* Previous Button */

    const previous = createPageButton(
      `← ${getText(
        'previous-page',
        'Previous',
      )}`,
      currentPage - 1,
      currentPage === 1,
    );

    pagination.append(previous);

    /* Numbered Page Buttons */

    for (let page = 1; page <= totalPages; page += 1) {
      const pageButton = createPageButton(
        String(page),
        page,
      );

      pagination.append(pageButton);
    }

    /* Next Button */

    const next = createPageButton(
      `${getText(
        'next-page',
        'Next',
      )} →`,
      currentPage + 1,
      currentPage === totalPages,
    );

    pagination.append(next);
  }

  /* ==========================================
     LOAD DESTINATIONS FROM JSON
  ========================================== */

  async function loadPage(page) {
    const activeRequest = ++requestId;

    /* Loading State */

    status.textContent = getText(
      'loading',
      'Loading destinations...',
    );

    grid.replaceChildren();

    pagination.replaceChildren();

    try {
      /* Build Spreadsheet URL */

      const url = new URL(
        jsonPath,
        window.location.href,
      );

      url.searchParams.set(
        'limit',
        String(PAGE_SIZE),
      );

      url.searchParams.set(
        'offset',
        String((page - 1) * PAGE_SIZE),
      );

      /* Fetch Spreadsheet JSON */

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(
          `Failed to fetch destinations: ${response.status}`,
        );
      }

      const json = await response.json();

      /* Validate Response */

      if (!Array.isArray(json.data)) {
        throw new Error(
          'Invalid spreadsheet JSON format',
        );
      }

      /* Ignore Outdated Requests */

      if (activeRequest !== requestId) {
        return;
      }

      /* Calculate Pagination */

      const total = Number(json.total) || 0;

      totalPages = Math.max(
        1,
        Math.ceil(total / PAGE_SIZE),
      );

      /* Handle Invalid Page */

      if (page > totalPages) {
        await loadPage(totalPages);
        return;
      }

      currentPage = page;

      /* Handle Empty Results */

      if (json.data.length === 0) {
        status.textContent = getText(
          'no-results',
          'No destinations found.',
        );

        return;
      }

      /* Render Destination Cards */

      const fragment = document.createDocumentFragment();

      json.data.forEach((destination) => {
        fragment.append(
          createCard(destination),
        );
      });

      grid.append(fragment);

      /* Results Count */

      const start = (currentPage - 1) * PAGE_SIZE + 1;

      const end = Math.min(
        currentPage * PAGE_SIZE,
        total,
      );

      status.textContent = `Showing ${start}–${end} of ${total} destinations`;

      /* Render Pagination */

      renderPagination();
    } catch (error) {
      if (activeRequest !== requestId) {
        return;
      }

      console.error(
        'Sweden Directory Error:',
        error,
      );

      status.textContent =
        'Unable to load destinations. Please try again.';

      /* Retry Button */

      const retry = createElement(
        'button',
        'directory-retry',
        'Retry',
      );

      retry.type = 'button';

      retry.addEventListener('click', () => {
        loadPage(page);
      });

      pagination.append(retry);
    }
  }

  /* ==========================================
     INITIAL LOAD
  ========================================== */

  await loadPage(1);
}