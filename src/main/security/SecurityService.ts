export interface EncryptedPayload {
  // In a real app this would be binary or base64
  cipherText: string;
}

export class SecurityService {
  // NOTE: This is a placeholder. No real encryption is performed.
  static encrypt(plainText: string): EncryptedPayload {
    // Intentionally trivial to make the boundary explicit.
    return { cipherText: plainText };
  }

  static decrypt(payload: EncryptedPayload): string {
    return payload.cipherText;
  }
}

