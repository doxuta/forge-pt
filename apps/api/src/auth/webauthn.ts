import {
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";

type Expected = { expectedChallenge: string; expectedOrigin: string; expectedRPID: string };

export type RegistrationResult =
  | { verified: false }
  | {
      verified: true;
      credentialId: string;
      publicKey: Uint8Array;
      counter: number;
      transports?: string[];
    };

/** Seam over @simplewebauthn/server so route tests can inject a fake. Both methods may throw. */
export type WebAuthnVerifier = {
  verifyRegistration(args: Expected & { response: unknown }): Promise<RegistrationResult>;
  verifyAuthentication(
    args: Expected & {
      response: unknown;
      credential: { id: string; publicKey: Uint8Array; counter: number };
    },
  ): Promise<{ verified: boolean; newCounter: number }>;
};

// User verification is required by default in both verify functions (requireUserVerification).
export const simpleWebAuthnVerifier: WebAuthnVerifier = {
  async verifyRegistration({ response, ...expected }) {
    const res = await verifyRegistrationResponse({
      ...expected,
      response: response as RegistrationResponseJSON,
    });
    if (!res.verified) return { verified: false };
    const { id, publicKey, counter, transports } = res.registrationInfo.credential;
    return { verified: true, credentialId: id, publicKey, counter, transports };
  },
  async verifyAuthentication({ response, credential, ...expected }) {
    const res = await verifyAuthenticationResponse({
      ...expected,
      response: response as AuthenticationResponseJSON,
      // Copy: the library wants Uint8Array<ArrayBuffer>, bytea comes back as Uint8Array<ArrayBufferLike>.
      credential: { ...credential, publicKey: new Uint8Array(credential.publicKey) },
    });
    return { verified: res.verified, newCounter: res.authenticationInfo.newCounter };
  },
};

/** UUID string -> its 16 raw bytes, used as the WebAuthn user handle. */
export const uuidToBytes = (id: string) =>
  new Uint8Array(Buffer.from(id.replaceAll("-", ""), "hex"));
