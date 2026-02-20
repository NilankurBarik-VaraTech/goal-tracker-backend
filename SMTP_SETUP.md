# SMTP Configuration Guide

The application now uses Nodemailer for sending emails. Configure your SMTP settings in the `.env` file.

## Environment Variables

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
FROM_EMAIL=your-email@gmail.com
```

## Common SMTP Providers

### Gmail
- **Host**: `smtp.gmail.com`
- **Port**: `587` (TLS) or `465` (SSL)
- **Note**: Use an [App Password](https://support.google.com/accounts/answer/185833) instead of your regular password

### Outlook/Office 365
- **Host**: `smtp.office365.com`
- **Port**: `587`

### SendGrid
- **Host**: `smtp.sendgrid.net`
- **Port**: `587`
- **User**: `apikey`
- **Pass**: Your SendGrid API key

### Mailgun
- **Host**: `smtp.mailgun.org`
- **Port**: `587`

### Amazon SES
- **Host**: `email-smtp.[region].amazonaws.com`
- **Port**: `587`

## Testing

After configuration, test the email service by triggering a password reset or change password flow.
