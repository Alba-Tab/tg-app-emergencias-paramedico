import { Insignia, type TonoInsignia } from '@/shared/ui/Insignia'

import type { EstadoAmbulancia as Estado } from './api'

const VISTAS: Record<Estado, { tono: TonoInsignia; texto: string }> = {
  SIN_TURNO: { tono: 'gris', texto: 'Sin turno' },
  DISPONIBLE: { tono: 'verde', texto: 'Disponible' },
  EN_ATENCION: { tono: 'ambar', texto: 'En atención' },
  FUERA_DE_SERVICIO: { tono: 'gris', texto: 'Fuera de servicio' },
}

type Props = {
  estado: Estado
  /** Grande y con flecha: en el encabezado del inicio, donde abre el turno. */
  grande?: boolean
}

export function EstadoAmbulancia({ estado, grande = false }: Props) {
  const vista = VISTAS[estado]
  return (
    <Insignia tono={vista.tono} conPunto alto={grande ? 40 : 28} conFlecha={grande}>
      {vista.texto}
    </Insignia>
  )
}
