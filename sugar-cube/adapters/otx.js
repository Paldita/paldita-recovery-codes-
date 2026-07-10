import axios from 'axios';

/**
 * OTX Adapter (AlienVault Threat Intelligence)
 * Contract: execute({ indicatorType, indicatorValue })
 */
export class OTXClient {
  async execute(input) {
    const indicatorType = input?.indicatorType;
    const indicatorValue = input?.indicatorValue;

    if (!indicatorType || !indicatorValue) {
      return {
        success: false,
        error: 'Missing indicatorType or indicatorValue parameters.',
        data: null,
        input,
      };
    }

    const apiKey = process.env.OTX_API_KEY;
    if (!apiKey) {
      return {
        success: false,
        error: 'OTX_API_KEY is not set in environment.',
        data: null,
        input,
      };
    }

    const url = `https://alienvault.com/${indicatorType}/${indicatorValue}/general`;

    try {
      const response = await axios.get(url, {
        headers: { 'X-OTX-API-KEY': apiKey },
        timeout: 30000,
      });

      const pulseCount = response?.data?.pulse_info?.count ?? 0;

      return {
        success: true,
        data: {
          indicator: indicatorValue,
          pulses_detected: pulseCount,
          raw_otx_data: response.data,
        },
        input,
      };
    } catch (err) {
      const message =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        String(err);

      return {
        success: false,
        error: message,
        data: null,
        input,
      };
    }
  }
}
