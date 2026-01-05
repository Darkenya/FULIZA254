export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phone_number, amount, loan_amount } = req.body;

    // Validate input
    if (!phone_number || !amount) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Safaricom M-Pesa Sandbox Configuration
    const MPESA_CONFIG = {
      consumerKey: 'YOUQTkOe27z4qtkRH5928kNT04PPOV0SLy34pCkYv3y6XN6rsHY', // Replace with your sandbox consumer key
      consumerSecret: 'IpZv0W0SzXF2OzociaOKhFhCvUVpQBGzQCGoMCX1hSZ5O6uOUkw0dBhywbkwlOr0', // Replace with your sandbox consumer secret
      shortcode: '174379',
      passkey: 'IpZv0W0SzXF2OzociaOKhFhCvUVpQBGzQCGoMCX1hSZ5O6uOUkw0dBhywbkwlOr0',
      callbackUrl: 'https://samttech.co.ke/callback'
    };

    // Get access token
    const getAccessToken = async () => {
      const auth = Buffer.from(`${MPESA_CONFIG.consumerKey}:${MPESA_CONFIG.consumerSecret}`).toString('base64');
      const response = await fetch('https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
        method: 'GET',
        headers: {
          'Authorization': `Basic ${auth}`
        }
      });
      const data = await response.json();
      if (!data.access_token) {
        throw new Error('Failed to get access token');
      }
      return data.access_token;
    };

    // Generate timestamp and password
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const password = Buffer.from(`${MPESA_CONFIG.shortcode}${MPESA_CONFIG.passkey}${timestamp}`).toString('base64');

    // Generate unique reference
    const randomStr = Math.random().toString(36).substring(2, 8).toUpperCase();
    const externalReference = `FLM-${Date.now()}-${randomStr}`;

    const payload = {
      BusinessShortCode: MPESA_CONFIG.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: parseInt(amount),
      PartyA: phone_number,
      PartyB: MPESA_CONFIG.shortcode,
      PhoneNumber: phone_number,
      CallBackURL: MPESA_CONFIG.callbackUrl,
      AccountReference: externalReference,
      TransactionDesc: 'Fuliza Boost Payment'
    };

    const accessToken = await getAccessToken();

    const response = await fetch('https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok || result.ResponseCode !== '0') {
      throw new Error(result.CustomerMessage || 'STK push failed');
    }

    res.status(200).json({
      success: true,
      reference: result.CheckoutRequestID,
      external_reference: externalReference
    });

  } catch (error) {
    console.error('Payment initiation error:', error);
    res.status(500).json({ 
      error: error.message || 'Internal server error' 
    });
  }
}