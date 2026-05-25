const VendorQueries = require('./queries/vendor.queries');

const VendorAnalytics = {
  getSalesAnalytics: async (vendorId) => VendorQueries.getVendorSalesAnalytics(vendorId),
  getFinancialReport: async (vendorId, filters) => VendorQueries.getVendorFinancialReport(vendorId, filters),
  getCustomerAnalytics: async (vendorId) => VendorQueries.getVendorCustomerAnalytics(vendorId),
};

module.exports = VendorAnalytics;
