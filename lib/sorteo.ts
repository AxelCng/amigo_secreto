/**
 * Algoritmo de sorteo del Amigo Secreto.
 * Genera una permutación sin puntos fijos (nadie se regala a sí mismo).
 */

export type SorteoAssignment = {
  giver_id: string
  receiver_id: string
}

export function realizarSorteo(participantIds: string[]): SorteoAssignment[] {
  if (participantIds.length < 3) {
    throw new Error('Se necesitan al menos 3 participantes para el sorteo')
  }

  const maxAttempts = 1000
  let attempts = 0

  while (attempts < maxAttempts) {
    const receivers = [...participantIds]
    for (let i = receivers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[receivers[i], receivers[j]] = [receivers[j], receivers[i]]
    }

    const isValid = participantIds.every((id, i) => id !== receivers[i])
    if (isValid) {
      return participantIds.map((giverId, i) => ({
        giver_id: giverId,
        receiver_id: receivers[i],
      }))
    }

    attempts++
  }

  throw new Error('No se pudo generar un sorteo válido. Intenta de nuevo.')
}
