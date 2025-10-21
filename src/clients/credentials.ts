export interface Credential {
  apply(headers: Record<string, string>): void
}

export class AnonymousCredential implements Credential {
  apply(_headers: Record<string, string>): void {
    // no-op
  }
}

export class BearerCredential implements Credential {
  constructor(private readonly token: string) {}

  apply(headers: Record<string, string>): void {
    headers.Authorization = `Bearer ${this.token}`
  }
}

export class ApiKeyCredential implements Credential {
  constructor(private readonly apiKeyId: string, private readonly apiSecret: string) {}

  apply(headers: Record<string, string>): void {
    headers.Authorization = `ApiKey ${this.apiKeyId}:${this.apiSecret}`
  }
}

export class CompositeCredential implements Credential {
  constructor(private readonly delegates: Credential[]) {}

  apply(headers: Record<string, string>): void {
    for (const delegate of this.delegates) {
      delegate.apply(headers)
    }
  }
}

export const buildCredential = ({
  bearerToken,
  apiKeyId,
  apiSecret,
}: {
  bearerToken?: string
  apiKeyId?: string
  apiSecret?: string
}): Credential => {
  const delegates: Credential[] = []

  if (bearerToken) {
    delegates.push(new BearerCredential(bearerToken))
  }

  if (apiKeyId && apiSecret) {
    delegates.push(new ApiKeyCredential(apiKeyId, apiSecret))
  }

  if (delegates.length === 0) {
    return new AnonymousCredential()
  }

  if (delegates.length === 1) {
    return delegates[0]
  }

  return new CompositeCredential(delegates)
}
