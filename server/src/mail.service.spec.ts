import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { MailService } from './mail.service.js';
import { clientOrigin } from './public-origin.js';

describe('Outbound account email', () => {
  let mail: MailService;
  let log: ReturnType<typeof vi.spyOn>;
  let errors: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    mail = new MailService();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('RENDER', '');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('CLIENT_URL', '');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('BREVO_API_KEY', '');
    vi.stubEnv('BREVO_FROM_EMAIL', '');
    vi.stubEnv('EMAIL_FROM', '');
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    errors = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('uses the public frontend for production links when CLIENT_URL is missing or invalid', () => {
    for (const CLIENT_URL of [
      '',
      'invalid',
      'http://localhost:3001',
      'https://user:pass@example.com',
      'https://example.com/path',
    ]) {
      expect(clientOrigin({ NODE_ENV: 'production', CLIENT_URL })).toBe(
        'https://syncflow-space.vercel.app',
      );
    }
    expect(clientOrigin({ RENDER: 'true', NODE_ENV: 'development' })).toBe(
      'https://syncflow-space.vercel.app',
    );
    expect(
      clientOrigin({
        NODE_ENV: 'production',
        CLIENT_URL: ' https://custom.example.com/ ',
      }),
    ).toBe('https://custom.example.com');
    expect(clientOrigin({ NODE_ENV: 'test' })).toBe('http://localhost:3001');
  });
  it('constructs complete fragment-based verification links', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(mail.link('/verify-email', 'abc123')).toBe(
      'https://syncflow-space.vercel.app/verify-email#token=abc123',
    );
  });
  it('refuses to claim production email delivery without a sending key and sender', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(mail.configured()).toBe(false);
    await expect(
      mail.send('user@example.com', 'Verify', 'test'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });
  it('also refuses console-only delivery on Render when NODE_ENV is not production', async () => {
    vi.stubEnv('RENDER', 'true');
    await expect(
      mail.send('user@example.com', 'Verify', 'test'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(log).not.toHaveBeenCalled();
  });
  it('labels local console links accurately as unsent email', async () => {
    expect(
      await mail.send('user@example.com', 'Verify', 'local-test-link'),
    ).toBe('console');
    expect(log).toHaveBeenCalled();
  });
  it('sends the expected Resend request and requires a provider receipt', async () => {
    vi.stubEnv('RESEND_API_KEY', ' re_test_key ');
    vi.stubEnv('EMAIL_FROM', ' SyncFlow <noreply@example.com> ');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ id: 'provider-receipt' }));
    vi.stubGlobal('fetch', fetchMock);
    expect(
      await mail.send('user@example.com', 'Verify account', 'Complete link'),
    ).toBe('email');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer re_test_key',
          'Content-Type': 'application/json',
        },
      }),
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      from: 'SyncFlow <noreply@example.com>',
      to: ['user@example.com'],
      subject: 'Verify account',
      text: 'Complete link',
    });
  });
  it('uses Brevo HTTPS with its verified sender and requires a message receipt', async () => {
    vi.stubEnv('BREVO_API_KEY', 'brevo_test');
    vi.stubEnv('BREVO_FROM_EMAIL', 'sender@gmail.com');
    vi.stubEnv('RESEND_API_KEY', 'old_resend');
    vi.stubEnv('EMAIL_FROM', 'onboarding@resend.dev');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ messageId: 'brevo-receipt' }));
    vi.stubGlobal('fetch', fetchMock);
    expect(mail.configured()).toBe(true);
    expect(await mail.send('friend@example.com', 'Verify', 'Link')).toBe(
      'email',
    );
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://api.brevo.com/v3/smtp/email',
    );
    expect(fetchMock.mock.calls[0][1].headers['api-key']).toBe('brevo_test');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      sender: { name: 'SyncFlow', email: 'sender@gmail.com' },
      to: [{ email: 'friend@example.com' }],
      subject: 'Verify',
      textContent: 'Link',
    });
    fetchMock.mockResolvedValue(
      Response.json({ id: 'wrong-provider-receipt' }),
    );
    await expect(
      mail.send('friend@example.com', 'Verify', 'Link'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
  it('does not fall back to the Resend test sender when Brevo setup is incomplete', () => {
    vi.stubEnv('BREVO_API_KEY', 'brevo_test');
    vi.stubEnv('RESEND_API_KEY', 'old_resend');
    vi.stubEnv('EMAIL_FROM', 'onboarding@resend.dev');
    expect(mail.configured()).toBe(false);
  });
  it.each([401, 403, 429, 500])(
    'reports provider HTTP %i as a send failure without logging recipients or credentials',
    async (status) => {
      vi.stubEnv('RESEND_API_KEY', 're_private_test_key');
      vi.stubEnv('EMAIL_FROM', 'noreply@example.com');
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            Response.json({ message: 'Sensitive provider body' }, { status }),
          ),
      );
      await expect(
        mail.send('private-recipient@example.com', 'Verify', 'private-token'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      const logs = errors.mock.calls.flat().join(' ');
      expect(logs).not.toMatch(
        /private-recipient|re_private_test_key|private-token|Sensitive provider body/,
      );
    },
  );
  it('does not report success for an invalid or empty provider receipt', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('EMAIL_FROM', 'noreply@example.com');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({})));
    await expect(
      mail.send('user@example.com', 'Verify', 'link'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
  it('handles transport failures without leaking their contents', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('EMAIL_FROM', 'noreply@example.com');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('secret transport detail')),
    );
    await expect(
      mail.send('user@example.com', 'Verify', 'link'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(errors.mock.calls.flat().join(' ')).not.toContain(
      'secret transport detail',
    );
  });
});
