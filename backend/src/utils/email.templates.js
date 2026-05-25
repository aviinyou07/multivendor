

const baseWrapper = (content) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MultiVendor Marketplace</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f7;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f7;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#6C63FF 0%,#4F46E5 100%);padding:32px 40px;text-align:center;">
              <h1 style="margin:0;color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                MultiVendor Marketplace
              </h1>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px;">
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#f8f8fb;padding:24px 40px;text-align:center;border-top:1px solid #eeeef5;">
              <p style="margin:0;color:#9898a6;font-size:12px;line-height:1.6;">
                This email was sent from MultiVendor Marketplace.<br/>
                If you did not perform this action, please ignore this email or contact support.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`;


const welcomeEmail = (name) => baseWrapper(`
  <h2 style="margin:0 0 12px;color:#1a1a2e;font-size:24px;font-weight:700;">Welcome aboard, ${name}!</h2>
  <p style="margin:0 0 20px;color:#4a4a6a;font-size:15px;line-height:1.7;">
    Thank you for creating your account on <strong>MultiVendor Marketplace</strong>. 
    You can now browse thousands of products from trusted vendors across India.
  </p>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td style="background:#f0effe;border-radius:8px;padding:20px;">
        <p style="margin:0;color:#4F46E5;font-size:14px;font-weight:600;">Your account is ready</p>
        <p style="margin:8px 0 0;color:#6666aa;font-size:13px;">Start shopping by browsing our latest products and exclusive deals.</p>
      </td>
    </tr>
  </table>
  <p style="margin:24px 0 0;color:#9898a6;font-size:13px;">Happy shopping!</p>
`);


const vendorApprovalEmail = (businessName) => baseWrapper(`
  <h2 style="margin:0 0 12px;color:#1a1a2e;font-size:24px;font-weight:700;">Your Vendor Account is Approved!</h2>
  <p style="margin:0 0 20px;color:#4a4a6a;font-size:15px;line-height:1.7;">
    Congratulations! Your business <strong>"${businessName}"</strong> has been reviewed and 
    <span style="color:#16a34a;font-weight:600;">approved</span> by our admin team.
  </p>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:20px;">
        <p style="margin:0;color:#15803d;font-size:14px;font-weight:600;">You can now:</p>
        <ul style="margin:8px 0 0;padding-left:20px;color:#166534;font-size:13px;line-height:2;">
          <li>List your products on the marketplace</li>
          <li>Manage orders and inventory</li>
          <li>Track earnings and settlements</li>
        </ul>
      </td>
    </tr>
  </table>
  <p style="margin:24px 0 0;color:#9898a6;font-size:13px;">Log in to your vendor panel to get started.</p>
`);


const vendorRejectionEmail = (businessName, reason) => baseWrapper(`
  <h2 style="margin:0 0 12px;color:#1a1a2e;font-size:24px;font-weight:700;">Vendor Application Update</h2>
  <p style="margin:0 0 20px;color:#4a4a6a;font-size:15px;line-height:1.7;">
    We regret to inform you that your application for <strong>"${businessName}"</strong> 
    could not be approved at this time.
  </p>
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:20px;">
        <p style="margin:0;color:#b91c1c;font-size:14px;font-weight:600;">Reason for rejection:</p>
        <p style="margin:8px 0 0;color:#7f1d1d;font-size:13px;line-height:1.6;">${reason || 'Please ensure all business documents and information are accurate and complete.'}</p>
      </td>
    </tr>
  </table>
  <p style="margin:20px 0 0;color:#4a4a6a;font-size:14px;line-height:1.7;">
    You may update your profile details and resubmit your application for review. 
    If you have questions, please contact our support team.
  </p>
`);


const orderConfirmationEmail = (orderNumber, items = [], totalAmount) => {
  const itemRows = items.map(item => `
    <tr>
      <td style="padding:10px 0;border-bottom:1px solid #eeeef5;color:#4a4a6a;font-size:13px;">${item.product_name || item.name}</td>
      <td style="padding:10px 0;border-bottom:1px solid #eeeef5;color:#4a4a6a;font-size:13px;text-align:center;">×${item.quantity}</td>
      <td style="padding:10px 0;border-bottom:1px solid #eeeef5;color:#1a1a2e;font-size:13px;font-weight:600;text-align:right;">₹${(Number(item.price) * item.quantity).toFixed(2)}</td>
    </tr>
  `).join('');

  return baseWrapper(`
    <h2 style="margin:0 0 6px;color:#1a1a2e;font-size:24px;font-weight:700;">Order Confirmed!</h2>
    <p style="margin:0 0 24px;color:#4a4a6a;font-size:14px;">Your order <strong style="color:#4F46E5;">${orderNumber}</strong> has been placed successfully.</p>
    
    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eeeef5;border-radius:8px;overflow:hidden;">
      <thead>
        <tr style="background:#f8f8fb;">
          <th style="padding:12px 16px;text-align:left;color:#6666aa;font-size:12px;font-weight:600;text-transform:uppercase;">Item</th>
          <th style="padding:12px 8px;text-align:center;color:#6666aa;font-size:12px;font-weight:600;text-transform:uppercase;">Qty</th>
          <th style="padding:12px 16px;text-align:right;color:#6666aa;font-size:12px;font-weight:600;text-transform:uppercase;">Price</th>
        </tr>
      </thead>
      <tbody style="padding:0 16px;">
        ${itemRows}
      </tbody>
    </table>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;">
      <tr>
        <td style="padding:16px;background:#f0effe;border-radius:8px;">
          <table width="100%">
            <tr>
              <td style="color:#4a4a6a;font-size:14px;">Order Total</td>
              <td style="color:#4F46E5;font-size:18px;font-weight:700;text-align:right;">₹${Number(totalAmount).toFixed(2)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin:24px 0 0;color:#9898a6;font-size:13px;">
      You can track your order status in the <strong>My Orders</strong> section of the app.
    </p>
  `);
};


const forgotPasswordEmail = (name, otp) => baseWrapper(`
  <h2 style="margin:0 0 12px;color:#1a1a2e;font-size:24px;font-weight:700;">Password Reset Request</h2>
  <p style="margin:0 0 20px;color:#4a4a6a;font-size:15px;line-height:1.7;">
    Hi <strong>${name}</strong>, we received a request to reset your password. 
    Use the OTP below to proceed. It is valid for <strong>15 minutes</strong>.
  </p>
  
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:24px;background:#f0effe;border-radius:12px;">
        <p style="margin:0 0 8px;color:#6666aa;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1px;">Your OTP Code</p>
        <p style="margin:0;color:#4F46E5;font-size:40px;font-weight:800;letter-spacing:12px;">${otp}</p>
      </td>
    </tr>
  </table>

  <p style="margin:20px 0 0;color:#b91c1c;font-size:13px;line-height:1.6;">
    <strong>Do not share this OTP with anyone.</strong> If you did not request a password reset, please ignore this email and your account will remain secure.
  </p>
`);

module.exports = {
  welcomeEmail,
  vendorApprovalEmail,
  vendorRejectionEmail,
  orderConfirmationEmail,
  forgotPasswordEmail,
};
