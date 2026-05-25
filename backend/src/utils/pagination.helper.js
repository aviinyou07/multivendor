/**
 * Standardizes pagination parameters and calculations.
 */
const PaginationHelper = {
  /**
   * Parses and standardizes page and limit options.
   * Enforces safe boundaries (e.g. limit bounds between 1 and 100) to prevent denial of service pagination abuse.
   * @param {object} params - The query params.
   * @param {number} [params.page=1] - The page number.
   * @param {number} [params.limit=10] - The items limit.
   * @param {number} [maxLimit=100] - The maximum allowed limit constraint.
   * @returns {object} The parsed page, limit, and offset.
   */
  parseOptions: (params = {}, maxLimit = 100) => {
    let page = parseInt(params.page || 1, 10);
    let limit = parseInt(params.limit || 10, 10);

    // Enforce positive integers
    if (isNaN(page) || page <= 0) page = 1;
    if (isNaN(limit) || limit <= 0) limit = 10;

    // Enforce upper boundary
    if (limit > maxLimit) limit = maxLimit;

    const offset = (page - 1) * limit;

    return {
      page,
      limit,
      offset,
    };
  },

  /**
   * Combines database records and counts to return pagination metadata envelopes.
   * @param {Array} items - The paginated rows.
   * @param {number} totalItems - Total records count.
   * @param {number} page - Current page.
   * @param {number} limit - Items limit per page.
   * @returns {object} Standardized paginated envelope matching response structure requirements.
   */
  buildMeta: (items, totalItems, page, limit) => {
    const total = parseInt(totalItems || 0, 10);
    const totalPages = Math.ceil(total / limit);

    return {
      items,
      pagination: {
        total_items: total,
        current_page: page,
        per_page: limit,
        total_pages: totalPages,
        has_more: page < totalPages,
      },
    };
  },
};

module.exports = PaginationHelper;
