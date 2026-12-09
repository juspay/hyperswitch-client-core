const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5252;

let mockData;
try {
  mockData = require('./mockData.js');
} catch (_) {
  mockData = {
    paymentIntentBody: {},
  };
}

const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
};

const logger = {
  info: message => {
    console.info(`${colors.bold}${colors.cyan}info${colors.reset} ${message}`);
  },
  error: (message, error = null) => {
    console.error(
      `${colors.bold}${colors.red}error${colors.reset} ${colors.red}${message}${colors.reset}`,
      error ? `\n${colors.reset}${JSON.stringify(error, null, 2)}` : '',
    );
  },
  warn: message => {
    console.warn(
      `${colors.bold}${colors.yellow}warn${colors.reset} ${message}`,
    );
  },
  debug: (message, data = null) => {
    if (process.env.NODE_ENV === 'development') {
      console.debug(
        `${colors.bold}${colors.green}debug ${colors.reset}${message}`,
        data
          ? `\n${colors.dim}${JSON.stringify(data, null, 2)}${colors.reset}`
          : '',
      );
    }
  },
};

app.use(cors());
app.use(express.json());

const HYPERSWITCH_SECRET_KEY = process.env.HYPERSWITCH_SECRET_KEY;
const HYPERSWITCH_PUBLISHABLE_KEY = process.env.HYPERSWITCH_PUBLISHABLE_KEY;
const PROFILE_ID = process.env.PROFILE_ID;
const HYPERSWITCH_BASE_URL =
  (process.env.HYPERSWITCH_SANDBOX_URL ||
    process.env.HYPERSWITCH_INTEG_URL ||
    'https://app.hyperswitch.io') + '/api';
const NETCETERA_SDK_API_KEY = process.env.NETCETERA_SDK_API_KEY;

// PMM (payment method session) uses the same env keys/account as payments.
if (!HYPERSWITCH_SECRET_KEY || !HYPERSWITCH_PUBLISHABLE_KEY) {
  logger.warn('Missing required environment variables');
  logger.warn('HYPERSWITCH_PUBLISHABLE_KEY: ' + !!HYPERSWITCH_PUBLISHABLE_KEY);
  logger.warn('HYPERSWITCH_SECRET_KEY: ' + !!HYPERSWITCH_SECRET_KEY);
  logger.warn('PROFILE_ID: ' + !!PROFILE_ID);
  logger.warn('PROFILE_ID: ' + !!NETCETERA_SDK_API_KEY);
  process.exit(1);
}

const makeHyperswitchRequest = async (endpoint, options = {}) => {
  const url = `${HYPERSWITCH_BASE_URL}${endpoint}`;
  const config = {
    headers: {
      'Content-Type': 'application/json',
      'api-key': HYPERSWITCH_SECRET_KEY,
    },
    ...options,
  };

  const response = await fetch(url, config);
  const data = await response.json();

  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.response = {status: response.status, data};
    throw error;
  }

  return {data};
};

app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: {
      baseUrl: HYPERSWITCH_BASE_URL,
      hasSecretKey: !!HYPERSWITCH_SECRET_KEY,
      hasPublishableKey: !!HYPERSWITCH_PUBLISHABLE_KEY,
    },
  });
});

app.get('/create-payment-intent', async (req, res) => {
  try {
    // Account-specific IDs come from .env when set; they override mockData.
    const paymentData = {
      ...mockData.paymentIntentBody,
      amount: 100,
      currency: 'USD',
    };

    if (process.env.HYPERSWITCH_CUSTOMER_ID) {
      paymentData.customer_id = process.env.HYPERSWITCH_CUSTOMER_ID;
    }

    if (process.env.PROFILE_ID) {
      paymentData.profile_id = process.env.PROFILE_ID;
    }

    logger.debug('Creating payment intent with data', paymentData);

    const response = await makeHyperswitchRequest('/payments', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });

    logger.debug('Payment intent created successfully', {
      payment_id: response.data.payment_id,
    });

    res.json({
      publishableKey: HYPERSWITCH_PUBLISHABLE_KEY,
      sdkAuthorization: response.data.sdk_authorization,
      paymentId: response.data.payment_id,
      profileId: PROFILE_ID,
    });
  } catch (error) {
    logger.error(
      'Error creating payment intent',
      error.response?.data || error.message,
    );

    res.status(error.response?.status || 500).json({
      error: 'Failed to create payment intent',
      details: error.response?.data || error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.post('/create-payment-intent', async (req, res) => {
  try {
    // Account-specific IDs come from .env when set; they override mockData.
    const paymentData = {
      ...mockData.paymentIntentBody,
      ...req.body,
    };

    if (process.env.HYPERSWITCH_CUSTOMER_ID) {
      paymentData.customer_id = process.env.HYPERSWITCH_CUSTOMER_ID;
    }

    if (process.env.PROFILE_ID) {
      paymentData.profile_id = process.env.PROFILE_ID;
    }

    logger.debug('Creating payment intent with data', paymentData);

    const response = await makeHyperswitchRequest('/payments', {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });

    logger.debug('Payment intent created successfully', {
      payment_id: response.data.payment_id,
    });

    res.json({
      publishableKey: HYPERSWITCH_PUBLISHABLE_KEY,
      sdkAuthorization: response.data.sdk_authorization,
      paymentId: response.data.payment_id,
      profileId: PROFILE_ID,
    });
  } catch (error) {
    logger.error(
      'Error creating payment intent',
      error.response?.data || error.message,
    );

    res.status(error.response?.status || 500).json({
      error: 'Failed to create payment intent',
      details: error.response?.data || error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/* Which vault the session's profile uses, read as the SDK reads it
   (src/payment-methods/session/fetchVaultDetails.ts), so that the native demos
   can name it: VaultDetails.Hyperswitch or VaultDetails.Vgs. */
function vaultOf(session) {
  const isRecord = value =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  const own = isRecord(session) ? session.vault_details : undefined;
  if (isRecord(own) && typeof own.vault_type === 'string' && isRecord(own.vault_data)) {
    return vaultData(own.vault_type.toLowerCase(), own.vault_data);
  }
  const external = isRecord(session) ? session.external_vault_details : undefined;
  if (!isRecord(external)) {
    return {type: 'hyperswitch'};
  }
  const [name, data] = Object.entries(external).find(([, value]) => isRecord(value)) ?? [];
  return name ? vaultData(name.toLowerCase(), data) : {type: 'unknown'};
}

function vaultData(type, data) {
  if (type !== 'vgs') {
    return {type};
  }
  return {
    type,
    vaultId: data.external_vault_id ?? data.vault_id ?? null,
    environment: data.sdk_env ?? data.environment ?? null,
    routeId: data.route_id ?? null,
    cname: data.cname ?? null,
  };
}

app.post('/create-payment-method-session', async (req, res) => {
  try {
    const profileId = process.env.PROFILE_ID;
    if (!profileId) {
      return res.status(400).json({
        error: 'PROFILE_ID is required to create a payment-method session',
      });
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `api-key=${HYPERSWITCH_SECRET_KEY}`,
      'X-Profile-Id': profileId,
    };

    // Same session body for every platform's demo (iOS/Android/web);
    // individual callers may override via req.body.
    const body = {
      customer_id: process.env.HYPERSWITCH_CUSTOMER_ID,
      storage_type: 'persistent',
      keep_alive: true,
      billing: {
        address: {first_name: 'hellow', last_name: 'world'},
        email: 'example@example.com',
      },
      ...req.body,
    };

    logger.debug('Creating payment-method session', body);

    const response = await makeHyperswitchRequest(
      '/v1/payment-method-sessions',
      {method: 'POST', headers, body: JSON.stringify(body)},
    );

    logger.debug('Payment-method session created', {id: response.data.id});

    res.json({
      publishableKey: HYPERSWITCH_PUBLISHABLE_KEY,
      profileId,
      sdkAuthorization: response.data.sdk_authorization,
      pmSessionId: response.data.id,
      vault: vaultOf(response.data),
    });
  } catch (error) {
    logger.error(
      'Error creating payment-method session',
      error.response?.data || error.message,
    );
    res.status(error.response?.status || 500).json({
      error: 'Failed to create payment-method session',
      details: error.response?.data || error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.post('/create-authentication', async (req, res) => {
  try {
    const authenticationData = {
      amount: 1000,
      currency: 'USD',
      customer_details: {
        id: process.env.CTP_CUSTOMER_ID,
        email: process.env.CTP_CUSTOMER_EMAIL,
      },
      authentication_connector: 'ctp_visa',
      profile_id: process.env.PROFILE_ID,
      ...req.body,
    };

    logger.debug('Creating authentication with data', authenticationData);

    const url = `${HYPERSWITCH_BASE_URL}/authentication`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'api-key': process.env.HYPERSWITCH_SECRET_KEY,
        'x-feature': 'router-custom-be',
        'x-profile-id': process.env.PROFILE_ID,
      },
      body: JSON.stringify(authenticationData),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${JSON.stringify(data)}`);
    }

    logger.debug('Authentication created successfully', {
      authentication_id: data.authentication_id,
    });

    res.json({
      publishableKey: process.env.HYPERSWITCH_PUBLISHABLE_KEY,
      sdkAuthorization: data.sdk_authorization,
      clientSecret: data.client_secret,
      profileId: data.profile_id,
      authenticationId: data.authentication_id,
      merchantId: data.merchant_id,
    });
  } catch (error) {
    logger.error('Error creating authentication', error.message);

    res.status(500).json({
      error: 'Failed to create authentication',
      details: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.get('/netcetera-sdk-api-key', (_, res) => {
  if (!!NETCETERA_SDK_API_KEY) {
    res.status(200).json({
      netceteraApiKey: NETCETERA_SDK_API_KEY,
      timestamp: new Date().toISOString(),
    });
  } else {
    res.status(500).json({
      error: 'Not Configured',
      timestamp: new Date().toISOString(),
    });
  }
});

app.post('/update-payment', async (req, res) => {
  try {
    const {paymentId, ...updateFields} = req.body;

    logger.debug('Updating payment intent with data', updateFields);

    const response = await makeHyperswitchRequest(`/payments/${paymentId}`, {
      method: 'POST',
      body: JSON.stringify(updateFields),
    });

    logger.debug('Payment intent updated successfully', {
      payment_id: response.data.payment_id,
    });

    res.json({
      sdkAuthorization: response.data.sdk_authorization,
    });
  } catch (error) {
    logger.error(
      'Error updating payment intent',
      error.response?.data || error.message,
    );

    res.status(error.response?.status || 500).json({
      error: 'Failed to update intent',
      details: error.response?.data || error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

/*
 * What a merchant's own server does with the token the Payment Methods SDK's
 * CardForm.tokenize() returns: create a payment, then confirm it with the token.
 * The SDK only saves the card; paying is the merchant's server's job. For the
 * demos' "Pay with this token" button. Body: { paymentToken, amount?, currency?,
 * paymentMethodType? }. Replies with the outcome only, never the token.
 */
/* One payment per token, ever. The demo apps never retry a confirm, and this
   refuses a second one anyway (a double tap, an answer lost on the way back),
   so a token cannot start a second charge. In memory, while the server runs. */
const paymentsByToken = new Map();

app.post('/confirm-with-token', async (req, res) => {
  const {paymentToken, amount, currency, paymentMethodType} = req.body ?? {};
  if (typeof paymentToken !== 'string' || paymentToken === '') {
    return res.status(400).json({error: 'paymentToken is required'});
  }
  if (paymentsByToken.has(paymentToken)) {
    return res.status(409).json({
      error: 'This token was already used for a payment.',
      paymentId: paymentsByToken.get(paymentToken),
    });
  }
  paymentsByToken.set(paymentToken, null);
  try {
    const payment = {
      amount: amount ?? 6540,
      currency: currency ?? 'USD',
      confirm: false,
      capture_method: 'automatic',
      authentication_type: 'no_three_ds',
    };
    if (PROFILE_ID) {
      payment.profile_id = PROFILE_ID;
    }
    if (process.env.HYPERSWITCH_CUSTOMER_ID) {
      payment.customer_id = process.env.HYPERSWITCH_CUSTOMER_ID;
    }
    const created = await makeHyperswitchRequest('/payments', {
      method: 'POST',
      body: JSON.stringify(payment),
    });
    const paymentId = created.data.payment_id;
    paymentsByToken.set(paymentToken, paymentId);
    logger.debug('Confirming a payment with a saved-card token', {
      payment_id: paymentId,
    });

    const confirmed = await makeHyperswitchRequest(
      `/payments/${encodeURIComponent(paymentId)}/confirm`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': HYPERSWITCH_SECRET_KEY,
          'X-Integration-Type': 'server',
        },
        body: JSON.stringify({
          payment_method: 'card',
          payment_method_type: paymentMethodType ?? 'credit',
          payment_token: paymentToken,
        }),
      },
    );
    const data = confirmed.data;
    res.json({
      paymentId: data.payment_id,
      status: data.status,
      connector: data.connector ?? null,
      errorCode: data.error_code ?? null,
      errorMessage: data.error_message ?? null,
    });
  } catch (error) {
    const details = error.response?.data?.error ?? {};
    logger.error('Error confirming with a token', {
      status: error.response?.status,
      code: details.code,
      message: details.message ?? error.message,
    });
    res.status(error.response?.status || 500).json({
      error: 'Failed to confirm with the token',
      errorCode: details.code ?? null,
      errorMessage: details.message ?? error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.use((error, req, res, next) => {
  logger.error('Unhandled error', error);
  res.status(500).json({
    error: 'Internal server error',
    timestamp: new Date().toISOString(),
  });
});

app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    path: req.path,
    method: req.method,
    timestamp: new Date().toISOString(),
  });
});

app
  .listen(PORT, '0.0.0.0', () => {
    logger.info(`🚀 Hyperswitch server running on port ${PORT}`);
    logger.info(`📋 Health check: http://localhost:${PORT}/health`);
    logger.info(
      `💳 Create payment: POST http://localhost:${PORT}/create-payment-intent`,
    );
    logger.info(`🌐 Environment: ${HYPERSWITCH_BASE_URL}`);
    logger.info(
      `📱 Server accessible from Android simulator via 10.0.2.2:${PORT}`,
    );
  })
  .on('error', err => {
    if (err.code === 'EADDRINUSE') {
      logger.error(`❌ Port ${PORT} is already in use!`);
      process.exit(1);
    } else {
      logger.error('Server error:', err);
      process.exit(1);
    }
  });

module.exports = app;
