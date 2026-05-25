const RankingQueries = require('./queries/ranking.queries');
const SubscriptionQueries = require('../subscriptions/queries/subscription.queries');
const AdsQueries = require('../ads/queries/ads.queries');
const logger = require('../../utils/logger');

const WEIGHTS = {
  ORGANIC: 0.25,
  SUBSCRIPTION: 0.20,
  AD_BID: 0.20,
  CTR: 0.15,
  CONVERSION: 0.10,
  VENDOR_RATING: 0.07,
  DELIVERY: 0.03,
};

const FEATURED_BONUS = 0.10;
const MAX_BID = 500;

const normalize = (value, max) => (max > 0 ? Math.min(value / max, 1) : 0);

const computeOrganicScore = (product, maxConversions = 1) => {
  const salesScore = normalize(product.conversions, maxConversions);
  const ageInDays = (Date.now() - new Date(product.product_created_at).getTime()) / (1000 * 60 * 60 * 24);
  const recencyBoost = Math.max(0, 1 - (ageInDays / 30)) * 0.2;
  const featuredBonus = product.is_featured ? FEATURED_BONUS : 0;

  return Math.min(salesScore + recencyBoost + featuredBonus, 1.0);
};

const computeCtrScore = (impressions, clicks) => {
  if (!impressions || impressions === 0) return 0;
  return Math.min(clicks / impressions, 1.0);
};

const computeConversionScore = (clicks, conversions) => {
  if (!clicks || clicks === 0) return 0;
  return Math.min(conversions / clicks, 1.0);
};

const computeVendorRatingScore = (avgRating) => {
  return Math.min(parseFloat(avgRating || 0) / 5.0, 1.0);
};

const computeDeliveryScore = (deliveryScore) => {
  return Math.min(parseFloat(deliveryScore || 100) / 100, 1.0);
};

const getSubscriptionBoost = async (vendorId) => {
  try {
    const { plan } = await SubscriptionQueries.getVendorEffectivePlan(vendorId);
    return parseFloat(plan?.visibility_weight || 0);
  } catch {
    return 0;
  }
};

const getAdBidScore = async (productId) => {
  try {
    const maxBid = await AdsQueries.getMaxActiveBidForProduct(productId);
    return Math.min(maxBid / MAX_BID, 1.0);
  } catch {
    return 0;
  }
};

const computeAndSaveProductRank = async (product, maxConversions = 1) => {
  const [vendorPerf, subscriptionBoost, adBidScore] = await Promise.all([
    RankingQueries.getVendorPerformance(product.vendor_id),
    getSubscriptionBoost(product.vendor_id),
    getAdBidScore(product.product_id),
  ]);

  const organicScore = computeOrganicScore(product, maxConversions);
  const ctrScore = computeCtrScore(product.impressions, product.clicks);
  const conversionScore = computeConversionScore(product.clicks, product.conversions);
  const vendorRatingScore = computeVendorRatingScore(vendorPerf?.avg_rating);
  const deliveryScore = computeDeliveryScore(vendorPerf?.delivery_score);

  const finalRankScore =
    (organicScore * WEIGHTS.ORGANIC) +
    (subscriptionBoost * WEIGHTS.SUBSCRIPTION) +
    (adBidScore * WEIGHTS.AD_BID) +
    (ctrScore * WEIGHTS.CTR) +
    (conversionScore * WEIGHTS.CONVERSION) +
    (vendorRatingScore * WEIGHTS.VENDOR_RATING) +
    (deliveryScore * WEIGHTS.DELIVERY);

  await RankingQueries.upsertRankScore({
    productId: product.product_id,
    organicScore: parseFloat(organicScore.toFixed(4)),
    subscriptionBoost: parseFloat(subscriptionBoost.toFixed(4)),
    adBidScore: parseFloat(adBidScore.toFixed(4)),
    ctrScore: parseFloat(ctrScore.toFixed(4)),
    conversionScore: parseFloat(conversionScore.toFixed(4)),
    vendorRatingScore: parseFloat(vendorRatingScore.toFixed(4)),
    deliveryScore: parseFloat(deliveryScore.toFixed(4)),
    finalRankScore: parseFloat(finalRankScore.toFixed(4)),
  });

  return parseFloat(finalRankScore.toFixed(4));
};

const recomputeAllRankScores = async () => {
  logger.info('[RankingEngine] Starting optimized bulk batch rank recompute...');
  const startTime = Date.now();

  
  await RankingQueries.upsertAllVendorsPerformance();
  logger.info('[RankingEngine] Bulk refreshed performance snapshots for all vendors.');

  
  const products = await RankingQueries.getAllActiveProductsForRanking();
  if (products.length === 0) {
    return { updated: 0, total: 0, elapsedMs: Date.now() - startTime };
  }

  
  const db = require('../../config/db').pool;

  
  const [vendorPerfRows] = await db.query('SELECT * FROM vendor_performance');
  const vendorPerfMap = new Map(vendorPerfRows.map(vp => [vp.vendor_id, vp]));

  
  const [subRows] = await db.query(`
    SELECT vs.vendor_id, sp.visibility_weight 
    FROM vendor_subscriptions vs
    JOIN subscription_plans sp ON vs.plan_id = sp.id
    WHERE vs.status = 'active' AND (vs.expires_at IS NULL OR vs.expires_at > NOW())
  `);
  const subBoostMap = new Map(subRows.map(s => [s.vendor_id, s.visibility_weight]));

  
  const [adRows] = await db.query(`
    SELECT product_id, MAX(bid_amount) AS max_bid
    FROM ad_campaigns
    WHERE status = 'active' AND (total_budget - total_spend) > 0
    GROUP BY product_id
  `);
  const adBidMap = new Map(adRows.map(ad => [ad.product_id, ad.max_bid]));

  
  const maxConversions = Math.max(...products.map((product) => product.conversions), 1);
  const rankRowsToUpsert = [];

  for (const product of products) {
    const vendorId = product.vendor_id;
    const productId = product.product_id;

    const vendorPerf = vendorPerfMap.get(vendorId) || null;
    const subscriptionBoost = parseFloat(subBoostMap.get(vendorId) || 0);
    const maxBid = parseFloat(adBidMap.get(productId) || 0);
    const adBidScore = Math.min(maxBid / MAX_BID, 1.0);

    const organicScore = computeOrganicScore(product, maxConversions);
    const ctrScore = computeCtrScore(product.impressions, product.clicks);
    const conversionScore = computeConversionScore(product.clicks, product.conversions);
    const vendorRatingScore = computeVendorRatingScore(vendorPerf?.avg_rating);
    const deliveryScore = computeDeliveryScore(vendorPerf?.delivery_score);

    const finalRankScore =
      (organicScore * WEIGHTS.ORGANIC) +
      (subscriptionBoost * WEIGHTS.SUBSCRIPTION) +
      (adBidScore * WEIGHTS.AD_BID) +
      (ctrScore * WEIGHTS.CTR) +
      (conversionScore * WEIGHTS.CONVERSION) +
      (vendorRatingScore * WEIGHTS.VENDOR_RATING) +
      (deliveryScore * WEIGHTS.DELIVERY);

    rankRowsToUpsert.push([
      productId,
      parseFloat(organicScore.toFixed(4)),
      parseFloat(subscriptionBoost.toFixed(4)),
      parseFloat(adBidScore.toFixed(4)),
      parseFloat(ctrScore.toFixed(4)),
      parseFloat(conversionScore.toFixed(4)),
      parseFloat(vendorRatingScore.toFixed(4)),
      parseFloat(deliveryScore.toFixed(4)),
      parseFloat(finalRankScore.toFixed(4)),
      new Date()
    ]);
  }

  
  if (rankRowsToUpsert.length > 0) {
    const sql = `
      INSERT INTO product_rank_scores
        (product_id, organic_score, subscription_boost, ad_bid_score, ctr_score,
         conversion_score, vendor_rating_score, delivery_score, final_rank_score, last_computed_at)
      VALUES ?
      ON DUPLICATE KEY UPDATE
        organic_score       = VALUES(organic_score),
        subscription_boost  = VALUES(subscription_boost),
        ad_bid_score        = VALUES(ad_bid_score),
        ctr_score           = VALUES(ctr_score),
        conversion_score    = VALUES(conversion_score),
        vendor_rating_score = VALUES(vendor_rating_score),
        delivery_score      = VALUES(delivery_score),
        final_rank_score    = VALUES(final_rank_score),
        last_computed_at    = NOW()
    `;
    await db.query(sql, [rankRowsToUpsert]);
  }

  const elapsed = Date.now() - startTime;
  logger.info(`[RankingEngine] Bulk batch complete. Re-ranked ${products.length} products in ${elapsed}ms`);

  return { updated: products.length, total: products.length, elapsedMs: elapsed };
};

const recomputeProductRank = async (productId) => {
  const product = await RankingQueries.getProductForRanking(productId);
  if (!product) return null;

  const maxConversions = Math.max(await RankingQueries.getMaxProductConversions(), 1);
  const score = await computeAndSaveProductRank(product, maxConversions);
  logger.info(`[RankingEngine] Recomputed rank for product ${productId}: ${score}`);
  return score;
};

const updateVendorSubscriptionBoost = async (vendorId) => {
  const boost = await getSubscriptionBoost(vendorId);

  await require('../../config/db').pool.query(
    `UPDATE product_rank_scores prs
     JOIN products p ON prs.product_id = p.id
     SET prs.subscription_boost = ?,
         prs.final_rank_score = (
           prs.organic_score * ${WEIGHTS.ORGANIC} +
           ? * ${WEIGHTS.SUBSCRIPTION} +
           prs.ad_bid_score * ${WEIGHTS.AD_BID} +
           prs.ctr_score * ${WEIGHTS.CTR} +
           prs.conversion_score * ${WEIGHTS.CONVERSION} +
           prs.vendor_rating_score * ${WEIGHTS.VENDOR_RATING} +
           prs.delivery_score * ${WEIGHTS.DELIVERY}
         )
     WHERE p.vendor_id = ?`,
    [boost, boost, vendorId]
  );

  logger.info(`[RankingEngine] Updated subscription boost for vendor ${vendorId} (boost=${boost})`);
};

module.exports = {
  recomputeAllRankScores,
  recomputeProductRank,
  updateVendorSubscriptionBoost,
  computeAndSaveProductRank,
  WEIGHTS,
};
