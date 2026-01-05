export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { reference } = req.query;

    if (!reference) {
      return res.status(400).json({ error: 'Reference is required' });
    }

    // Safaricom M-Pesa Sandbox Configuration
    const MPESA_CONFIG = {
      consumerKey: 'YOUQTkOe27z4qtkRH5928kNT04PPOV0SLy34pCkYv3y6XN6rsHY', // Replace with your sandbox consumer key
      consumerSecret: 'IpZv0W0SzXF2OzociaOKhFhCvUVpQBGzQCGoMCX1hSZ5O6uOUkw0dBhywbkwlOr0', // Replace with your sandbox consumer secret
      shortcode: '174379',
      passkey: 'IpZv0W0SzXF2OzociaOKhFhCvUVpQBGzQCGoMCX1hSZ5O6uOUkw0dBhywbkwlOr0'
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

    const payload = {
      BusinessShortCode: MPESA_CONFIG.shortcode,
      Password: password,
      Timestamp: timestamp,
      CheckoutRequestID: reference
    };

    const accessToken = await getAccessToken();

    const response = await fetch('https://sandbox.safaricom.co.ke/mpesa/stkpushquery/v1/query', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.CustomerMessage || 'Payment verification failed');
    }

    // Determine status based on ResultCode
    let status = 'pending';
    if (result.ResponseCode === '0') {
      if (result.ResultCode === '0') {
        status = 'completed';
      } else if (result.ResultCode === '1') {
        status = 'cancelled';
      } else {
        status = 'failed';
      }
    }

    res.status(200).json({
      success: true,
      status: status,
      data: result
    });

  } catch (error) {
    console.error('Payment verification error:', error);
    res.status(500).json({ 
      error: error.message || 'Internal server error',
      success: false
    });
  }
}