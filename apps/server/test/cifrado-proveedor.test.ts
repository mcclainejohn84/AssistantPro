import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { crearCifrador, generarClave } from '../src/cifrado';
import { ALCANCE_CALENDARIO, crearProveedorGoogle, ErrorGoogle } from '../src/google/proveedor';
import { mensajeDeErrorGoogle } from '../src/google/calendario';

describe('cifrado de los tokens guardados', () => {
  const cifrador = crearCifrador(generarClave());

  it('cifra y descifra, y cada vez sale distinto', () => {
    const a = cifrador.cifrar('token-de-refresco');
    const b = cifrador.cifrar('token-de-refresco');
    expect(a).not.toBe(b);
    expect(a).not.toContain('token');
    expect(cifrador.descifrar(a)).toBe('token-de-refresco');
  });

  it('detecta cualquier manipulación y una clave distinta', () => {
    const cifrado = cifrador.cifrar('secreto');
    const [version, datos] = cifrado.split('.');
    const bytes = Buffer.from(datos!, 'base64url');
    bytes[bytes.length - 1]! ^= 1;
    expect(() => cifrador.descifrar(`${version}.${bytes.toString('base64url')}`)).toThrow();
    expect(() => crearCifrador(generarClave()).descifrar(cifrado)).toThrow();
  });

  it('exige una clave de 32 bytes', () => {
    expect(() => crearCifrador(Buffer.from('corta').toString('base64'))).toThrow('32 bytes');
  });
});

describe('cliente de Google', () => {
  const CLIENTE = 'cliente.apps.googleusercontent.com';

  async function firmador() {
    const { publicKey, privateKey } = await generateKeyPair('RS256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'clave-1', alg: 'RS256' };
    const claves = createLocalJWKSet({ keys: [jwk] });
    const firmar = (datos: Record<string, unknown>, opciones: { aud?: string; iss?: string; exp?: string } = {}) =>
      new SignJWT(datos)
        .setProtectedHeader({ alg: 'RS256', kid: 'clave-1' })
        .setIssuer(opciones.iss ?? 'https://accounts.google.com')
        .setAudience(opciones.aud ?? CLIENTE)
        .setIssuedAt()
        .setExpirationTime(opciones.exp ?? '1h')
        .sign(privateKey);
    return { claves, firmar };
  }

  const base = { sub: '123', email: 'Ana@Ejemplo.com', email_verified: true, name: 'Ana', nonce: 'nonce-1' };

  it('acepta un id_token bien firmado y normaliza el correo', async () => {
    const { claves, firmar } = await firmador();
    const google = crearProveedorGoogle({ clientId: CLIENTE, clientSecret: 's', claves });
    const identidad = await google.verificarIdToken(await firmar(base), 'nonce-1');
    expect(identidad).toEqual({ sub: '123', email: 'ana@ejemplo.com', emailVerificado: true, nombre: 'Ana', foto: null });
  });

  it('rechaza otro destinatario, otro emisor, caducado, otro nonce o sin firma válida', async () => {
    const { claves, firmar } = await firmador();
    const otro = await firmador();
    const google = crearProveedorGoogle({ clientId: CLIENTE, clientSecret: 's', claves });
    await expect(google.verificarIdToken(await firmar(base, { aud: 'otra-app' }), 'nonce-1')).rejects.toThrow();
    await expect(google.verificarIdToken(await firmar(base, { iss: 'https://evil.example.com' }), 'nonce-1')).rejects.toThrow();
    await expect(google.verificarIdToken(await firmar(base, { exp: '-10m' }), 'nonce-1')).rejects.toThrow();
    await expect(google.verificarIdToken(await firmar(base), 'nonce-2')).rejects.toBeInstanceOf(ErrorGoogle);
    await expect(google.verificarIdToken(await otro.firmar(base), 'nonce-1')).rejects.toThrow();
    // Un token "sin firma" (alg none) tampoco vale.
    const cabecera = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    const cuerpo = Buffer.from(JSON.stringify({ ...base, aud: CLIENTE, iss: 'https://accounts.google.com' })).toString('base64url');
    await expect(google.verificarIdToken(`${cabecera}.${cuerpo}.`, 'nonce-1')).rejects.toThrow();
  });

  it('pide el permiso del calendario con PKCE (S256), state, nonce y acceso sin conexión', () => {
    const google = crearProveedorGoogle({ clientId: CLIENTE, clientSecret: 's' });
    const url = new URL(
      google.urlAutorizacion({ state: 'st', nonce: 'no', codeChallenge: 'cc', redirectUri: 'http://127.0.0.1:3050/auth/google/callback' }),
    );
    expect(url.origin).toBe('https://accounts.google.com');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENTE,
      response_type: 'code',
      state: 'st',
      nonce: 'no',
      code_challenge: 'cc',
      code_challenge_method: 'S256',
      access_type: 'offline',
      // Al entrar no se fuerza otra vez la pantalla de permisos: solo para reconectar el calendario.
      prompt: 'select_account',
    });
    expect(url.searchParams.get('scope')).toContain(ALCANCE_CALENDARIO);
    const conPermisos = new URL(
      google.urlAutorizacion({ state: 'st', nonce: 'no', codeChallenge: 'cc', redirectUri: 'http://127.0.0.1:3050/auth/google/callback', permisos: true }),
    );
    expect(conPermisos.searchParams.get('prompt')).toBe('consent select_account');
  });

  it('canjea el código enviando el verificador PKCE y no sigue redirecciones', async () => {
    const llamadas: { url: string; init: RequestInit }[] = [];
    const google = crearProveedorGoogle({
      clientId: CLIENTE,
      clientSecret: 'secreto',
      fetch: (async (url: string, init: RequestInit) => {
        llamadas.push({ url, init });
        return new Response(JSON.stringify({ access_token: 'a', expires_in: 3600, id_token: 'i', scope: 'openid email' }), {
          status: 200,
        });
      }) as typeof fetch,
    });
    const tokens = await google.canjearCodigo({ code: 'c', codeVerifier: 'v', redirectUri: 'http://127.0.0.1:3050/auth/google/callback' });
    expect(tokens).toMatchObject({ accessToken: 'a', refreshToken: null, alcances: ['openid', 'email'] });
    expect(llamadas[0]!.url).toBe('https://oauth2.googleapis.com/token');
    // 'manual' y no 'error': Cloudflare Workers solo admite 'follow' y 'manual'.
    expect(llamadas[0]!.init.redirect).toBe('manual');
    const cuerpo = new URLSearchParams(String(llamadas[0]!.init.body));
    expect(cuerpo.get('code_verifier')).toBe('v');
    expect(cuerpo.get('grant_type')).toBe('authorization_code');
  });

  it('una redirección de Google se trata como error (no se sigue)', async () => {
    const google = crearProveedorGoogle({
      clientId: CLIENTE,
      clientSecret: 'secreto',
      fetch: (async () => new Response(null, { status: 302, headers: { location: 'https://otro.ejemplo/' } })) as unknown as typeof fetch,
    });
    const error = await google.refrescar('r').catch((fallo: unknown) => fallo);
    expect(error).toBeInstanceOf(ErrorGoogle);
    expect((error as ErrorGoogle).estado).toBe(302);
  });

  it('distingue un permiso retirado (invalid_grant) sin guardar el cuerpo de la respuesta', async () => {
    const google = crearProveedorGoogle({
      clientId: CLIENTE,
      clientSecret: 'secreto',
      fetch: (async () => new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'dato sensible' }), { status: 400 })) as unknown as typeof fetch,
    });
    const error = await google.refrescar('r').catch((fallo: unknown) => fallo);
    expect(error).toBeInstanceOf(ErrorGoogle);
    expect((error as ErrorGoogle).codigo).toBe('invalid_grant');
    expect((error as ErrorGoogle).message).not.toContain('dato sensible');
  });

  it('lee el motivo de un 403 de la API (p. ej. Calendar sin habilitar) sin guardar el mensaje', async () => {
    const cuerpo = {
      error: {
        code: 403,
        message: 'Google Calendar API has not been used in project 123 before or it is disabled. dato sensible',
        errors: [{ message: 'dato sensible', domain: 'usageLimits', reason: 'accessNotConfigured' }],
        status: 'PERMISSION_DENIED',
        details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED', domain: 'googleapis.com' }],
      },
    };
    const google = crearProveedorGoogle({
      clientId: CLIENTE,
      clientSecret: 'secreto',
      fetch: (async () => new Response(JSON.stringify(cuerpo), { status: 403 })) as unknown as typeof fetch,
    });
    const error = (await google.listarEventos('a', {}).catch((fallo: unknown) => fallo)) as ErrorGoogle;
    expect(error).toBeInstanceOf(ErrorGoogle);
    expect(error).toMatchObject({ estado: 403, codigo: 'PERMISSION_DENIED', motivo: 'SERVICE_DISABLED' });
    expect(error.message).not.toContain('dato sensible');
    expect(mensajeDeErrorGoogle(error)).toMatch(/API de Google Calendar no está habilitada/);
    expect(mensajeDeErrorGoogle(error, '419950751828')).toContain('número 419950751828');
  });

  it('sabe el número de proyecto de Google Cloud por el ID de cliente', () => {
    expect(crearProveedorGoogle({ clientId: '419950751828-abc123.apps.googleusercontent.com', clientSecret: 's' }).proyecto).toBe('419950751828');
    expect(crearProveedorGoogle({ clientId: CLIENTE, clientSecret: 's' }).proyecto).toBeNull();
  });

  it('un motivo con forma rara no se guarda', async () => {
    const cuerpo = { error: { status: 'PERMISSION_DENIED', errors: [{ reason: 'texto con espacios <b>' }] } };
    const google = crearProveedorGoogle({
      clientId: CLIENTE,
      clientSecret: 'secreto',
      fetch: (async () => new Response(JSON.stringify(cuerpo), { status: 403 })) as unknown as typeof fetch,
    });
    const error = (await google.listarEventos('a', {}).catch((fallo: unknown) => fallo)) as ErrorGoogle;
    expect(error.motivo).toBeUndefined();
  });

  it('el desafío PKCE de la app es el SHA-256 en base64url (43 caracteres)', () => {
    const desafio = createHash('sha256').update('verificador').digest('base64url');
    expect(desafio).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
