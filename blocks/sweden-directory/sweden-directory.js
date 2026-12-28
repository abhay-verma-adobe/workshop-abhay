const PAGE_SIZE = 20;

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

export default async function decorate(block) {
  const sourceLink = block.querySelector('a[href]');

  // Spreadsheet JSON URL
  const jsonPath = sourceLink
    ? sourceLink.href
    : '/sweden-travel-data.json';

  let currentPage = 1;
  let totalPages = 1;
  let requestId = 0;

  
  let placeholders = {};

  try {
    placeholders = await loadPlaceholders();
  } catch (error) {
    placeholders = {};
  }

  const getText = (key, fallback) => placeholders[key] || fallback;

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

  headerTitle.textContent = getText(
    'directory-title',
    'Explore Sweden',
  );

  headerDescription.textContent = getText(
    'directory-description',
    'Discover beautiful destinations, cultural attractions, and unforgettable experiences.',
  );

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

  function createCard(destination) {
    const card = createElement(
      'article',
      'destination-card',
    );

    if (destination.image) {
      const imageWrapper = createElement(
        'div',
        'destination-image',
      );

      const image = document.createElement('img');

      image.src = String(destination.image).trim();

      image.alt = destination.name || 'Sweden destination';

      image.loading = 'lazy';

      imageWrapper.append(image);

      card.append(imageWrapper);
    }

    const content = createElement(
      'div',
      'destination-content',
    );

    const category = createElement(
      'span',
      'destination-category',
      destination.category || 'Destination',
    );

    const title = createElement(
      'h3',
      'destination-title',
      destination.name || 'Untitled destination',
    );

    const region = createElement(
      'p',
      'destination-region',
      destination.region || '',
    );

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

  function renderPagination() {
    pagination.replaceChildren();

    if (totalPages <= 1) {
      return;
    }


    const previous = createPageButton(
      `← ${getText(
        'previous-page',
        'Previous',
      )}`,
      currentPage - 1,
      currentPage === 1,
    );

    pagination.append(previous);

    for (let page = 1; page <= totalPages; page += 1) {
      const pageButton = createPageButton(
        String(page),
        page,
      );

      pagination.append(pageButton);
    }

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

  async function loadPage(page) {
    requestId += 1;
    const activeRequest = requestId;

    status.textContent = getText(
      'loading',
      'Loading destinations...',
    );

    grid.replaceChildren();

    pagination.replaceChildren();

    try {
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

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(
          `Failed to fetch destinations: ${response.status}`,
        );
      }

      const json = await response.json();

      if (!Array.isArray(json.data)) {
        throw new Error(
          'Invalid spreadsheet JSON format',
        );
      }

      if (activeRequest !== requestId) {
        return;
      }

      const total = Number(json.total) || 0;

      totalPages = Math.max(
        1,
        Math.ceil(total / PAGE_SIZE),
      );

      if (page > totalPages) {
        await loadPage(totalPages);
        return;
      }

      currentPage = page;


      if (json.data.length === 0) {
        status.textContent = getText(
          'no-results',
          'No destinations found.',
        );

        return;
      }

      const fragment = document.createDocumentFragment();

      json.data.forEach((destination) => {
        fragment.append(
          createCard(destination),
        );
      });

      grid.append(fragment);

      const start = (currentPage - 1) * PAGE_SIZE + 1;

      const end = Math.min(
        currentPage * PAGE_SIZE,
        total,
      );

      status.textContent = `Showing ${start}–${end} of ${total} destinations`;
    
      renderPagination();
    } catch {
      if (activeRequest !== requestId) {
        return;
      }

      status.textContent = 'Unable to load destinations. Please try again.';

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
  await loadPage(1);
}
