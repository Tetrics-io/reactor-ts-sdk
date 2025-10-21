import { signSync, utils as secpUtils } from '@noble/secp256k1'
import { hmac } from '@noble/hashes/hmac'
import { sha256 } from '@noble/hashes/sha256'
import { concatBytes } from '@noble/hashes/utils'
import { keccak256, encodeAbiParameters, Hex, bytesToHex, hexToBytes, toHex } from 'viem'
import { PermitSignaturePayload } from '../types'

const EIP712_DOMAIN_TYPEHASH = keccak256(
  toHex('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'),
)
const TOKEN_PERMISSIONS_TYPEHASH = keccak256(toHex('TokenPermissions(address token,uint256 amount)'))
const PERMIT_BATCH_TRANSFER_FROM_TYPEHASH = keccak256(
  toHex('PermitBatchTransferFrom(TokenPermissions[] permitted,address spender,uint256 nonce,uint256 deadline)TokenPermissions(address token,uint256 amount)'),
)
const NAME_HASH = keccak256(toHex('Permit2'))
const VERSION_HASH = keccak256(toHex('1'))

if (!secpUtils.hmacSha256Sync || !secpUtils.sha256Sync) {
  secpUtils.hmacSha256Sync = (key, ...msgs) => hmac(sha256, key, concatBytes(...msgs))
  secpUtils.sha256Sync = (msg) => sha256(msg)
}

const toBigInt = (value: unknown): bigint => {
  if (typeof value === 'bigint') return value
  if (typeof value === 'number') return BigInt(value)
  if (typeof value === 'string') {
    if (value.startsWith('0x') || value.startsWith('0X')) {
      return BigInt(value)
    }
    return BigInt(value)
  }
  throw new Error(`Unsupported numeric value: ${value}`)
}

interface TokenPermission {
  token: `0x${string}`
  amount: string | number | bigint
}

interface PermitMessage {
  permitted: TokenPermission[]
  spender: `0x${string}`
  nonce: string | number | bigint
  deadline: string | number | bigint
}

export const hashPermit2TypedData = (typedData: PermitSignaturePayload['typed_data']): Hex => {
  const { domain, message } = typedData

  // Guard against NoPermit case and type-narrow message
  const permitMessage = message as unknown as PermitMessage
  if (!permitMessage || !permitMessage.permitted || permitMessage.permitted.length === 0) {
    throw new Error('Cannot sign NoPermit typed data - no token permissions present')
  }

  const tokenPermissionHashes = permitMessage.permitted.map(({ token, amount }) => {
    const encoded = encodeAbiParameters(
      [
        { type: 'bytes32' },
        { type: 'address' },
        { type: 'uint256' },
      ],
      [TOKEN_PERMISSIONS_TYPEHASH, token, toBigInt(amount)],
    )
    return keccak256(encoded)
  })

  const permittedHash = keccak256(
    `0x${tokenPermissionHashes.map((hash) => hash.slice(2)).join('')}` as Hex,
  )

  const structHash = keccak256(
    encodeAbiParameters(
      [
        { type: 'bytes32' },
        { type: 'bytes32' },
        { type: 'address' },
        { type: 'uint256' },
        { type: 'uint256' },
      ],
      [
        PERMIT_BATCH_TRANSFER_FROM_TYPEHASH,
        permittedHash,
        permitMessage.spender,
        toBigInt(permitMessage.nonce),
        toBigInt(permitMessage.deadline),
      ],
    ),
  )

  const verifyingContract = (domain.verifyingContract ?? domain.verifying_contract) as `0x${string}` | undefined
  if (!verifyingContract) {
    throw new Error('verifyingContract is required in domain')
  }

  const domainSeparator = keccak256(
    encodeAbiParameters(
      [
        { type: 'bytes32' },
        { type: 'bytes32' },
        { type: 'bytes32' },
        { type: 'uint256' },
        { type: 'address' },
      ],
      [
        EIP712_DOMAIN_TYPEHASH,
        NAME_HASH,
        VERSION_HASH,
        toBigInt(domain.chainId ?? domain.chain_id ?? 1),
        verifyingContract,
      ],
    ),
  )

  return keccak256(`0x1901${domainSeparator.slice(2)}${structHash.slice(2)}` as Hex)
}

export const signPermit2TypedData = (
  privateKey: `0x${string}`,
  typedData: PermitSignaturePayload['typed_data'],
): `0x${string}` => {
  const digest = hashPermit2TypedData(typedData)
  const [signature, recovery] = signSync(hexToBytes(digest), hexToBytes(privateKey), {
    der: false,
    recovered: true,
  })
  const v = (27 + recovery).toString(16).padStart(2, '0')
  const signatureHex = bytesToHex(signature)
  return (`0x${signatureHex.slice(2)}${v}`) as `0x${string}`
}
