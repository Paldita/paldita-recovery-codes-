/**
 * Payments Module
 * Razorpay + geo-routing + India pricing
 */

export {
  detectGeoLocation,
  getPriceInCurrency,
  createRazorpayOrder,
  verifyRazorpaySignature,
  enforceIndiaPricing,
  PRICING_TIERS,
  type PricingTier,
  type GeoLocation,
  type PriceQuote,
  type CountryCode,
  type CurrencyCode,
} from './razorpay.js';
