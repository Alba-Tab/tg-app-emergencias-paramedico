import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Text, XStack, YStack } from 'tamagui'

import { AsignacionPendiente } from '@/features/asignacion/AsignacionPendiente'
import { AtencionEnCurso } from '@/features/atencion/AtencionEnCurso'
import { atencionActivaQuery } from '@/features/atencion/queries'
import { tipoUnidad } from '@/features/atencion/textos'
import { BotonDemo } from '@/features/demo/BotonDemo'
import { DEMO } from '@/features/demo/bandera'
import { MapaDeIncidentes } from '@/features/incidentes/MapaDeIncidentes'
import { ErrorApi, mensajeDeError } from '@/shared/api/cliente'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'
import { PantallaDeEstado } from '@/shared/ui/PantallaDeEstado'

import { AvisoDeServicio } from './AvisoDeServicio'
import { DialogoIniciarTurno } from './DialogoIniciarTurno'
import { EstadoAmbulancia } from './EstadoAmbulancia'
import { olvidarParamedico, paramedicoGuardadoQuery, servicioActualQuery } from './queries'

/**
 * Pantalla principal: según el servicio del paramédico, su atención en curso, el mapa de incidentes o por qué no
 * puede operar.
 */
export function PantallaInicio() {
  const queryClient = useQueryClient()
  const margenes = useSafeAreaInsets()
  const paramedico = useQuery(paramedicoGuardadoQuery()).data
  const [pidiendoPin, setPidiendoPin] = useState(false)
  const servicio = useQuery({ ...servicioActualQuery(paramedico?.id ?? 0), enabled: paramedico != null })
  const enServicio = servicio.data?.enServicio === true
  const atencion = useQuery({ ...atencionActivaQuery(paramedico?.id ?? 0), enabled: paramedico != null && enServicio })
  const noReconocido = servicio.error instanceof ErrorApi && servicio.error.status === 404

  useEffect(() => {
    // El backend ya no tiene un paramédico activo con ese id: se vuelve a pedir la identificación.
    if (noReconocido) {
      void olvidarParamedico(queryClient)
    }
  }, [noReconocido, queryClient])

  if (servicio.isPending || noReconocido) {
    return <PantallaDeEstado cargando />
  }

  if (servicio.isError) {
    return (
      <PantallaDeEstado titulo="No pudimos cargar tu servicio" descripcion={mensajeDeError(servicio.error)}>
        <BotonPrincipal onPress={() => servicio.refetch()}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Reintentar
          </Button.Text>
        </BotonPrincipal>
      </PantallaDeEstado>
    )
  }

  const { ambulancia, paramedico: datosParamedico, turno } = servicio.data

  if (!enServicio || !ambulancia) {
    return (
      <PantallaDeEstado
        titulo="Todavía no tienes unidad"
        descripcion="Pídele al administrador que te asigne una ambulancia activa. Cuando lo haga, toca Actualizar y quedas en servicio."
      >
        <BotonPrincipal disabled={servicio.isFetching} onPress={() => servicio.refetch()}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Actualizar
          </Button.Text>
        </BotonPrincipal>
        <Button height={48} rounded={14} chromeless onPress={() => olvidarParamedico(queryClient)}>
          <Button.Text color="$texto" fontSize={15} fontWeight="500">
            {`No soy ${datosParamedico.nombreCompleto}`}
          </Button.Text>
        </Button>
      </PantallaDeEstado>
    )
  }

  // Sin turno abierto no está trabajando: no ve el mapa ni los incidentes, y su teléfono no transmite dónde está.
  if (!turno) {
    return (
      <YStack flex={1} bg="$fondo">
        <XStack items="center" gap={12} pl={20} pr={16} pt={margenes.top + 12} pb={12} bg="$superficie" borderBottomWidth={1} borderColor="$borde">
          <YStack flex={1} minW={0} gap={2}>
            <Text color="$texto" fontFamily="$mono" fontSize={18} fontWeight="600">
              {ambulancia.placa}
            </Text>
            <Text color="$textoSecundario" fontSize={14} numberOfLines={1}>
              {`${datosParamedico.nombreCompleto} · ${tipoUnidad(ambulancia.tipoUnidad)}`}
            </Text>
          </YStack>
          <EstadoAmbulancia estado={ambulancia.estado} />
        </XStack>
        <PantallaDeEstado
          titulo="No estás en turno"
          descripcion={`Cuando entres, tu unidad ${ambulancia.placa} va a contar como disponible y vas a empezar a compartir tu ubicación.`}
        >
          <BotonPrincipal onPress={() => setPidiendoPin(true)}>
            <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
              Iniciar turno
            </Button.Text>
          </BotonPrincipal>
          <Button height={48} rounded={14} chromeless onPress={() => olvidarParamedico(queryClient)}>
            <Button.Text color="$texto" fontSize={15} fontWeight="500">
              {`No soy ${datosParamedico.nombreCompleto}`}
            </Button.Text>
          </Button>
        </PantallaDeEstado>
        <DialogoIniciarTurno abierto={pidiendoPin} placa={ambulancia.placa} onCerrar={() => setPidiendoPin(false)} />
      </YStack>
    )
  }

  if (atencion.isPending) {
    return <PantallaDeEstado cargando />
  }

  if (atencion.isError) {
    return (
      <PantallaDeEstado titulo="No pudimos cargar tu atención" descripcion={mensajeDeError(atencion.error)}>
        <BotonPrincipal onPress={() => atencion.refetch()}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Reintentar
          </Button.Text>
        </BotonPrincipal>
      </PantallaDeEstado>
    )
  }

  return (
    <>
      {atencion.data ? (
        <AtencionEnCurso paramedicoId={datosParamedico.id} atencion={atencion.data} />
      ) : (
        <>
          <MapaDeIncidentes
            ambulancia={ambulancia}
            nombreParamedico={datosParamedico.nombreCompleto}
            inicioTurno={turno.inicio}
          />
          {/* Solo una unidad libre recibe asignaciones: con una atencion en curso no hay nada que confirmar. */}
          <AsignacionPendiente paramedicoId={datosParamedico.id} />
        </>
      )}
      <AvisoDeServicio paramedicoId={datosParamedico.id} placa={ambulancia.placa} />
      {DEMO ? <BotonDemo /> : null}
    </>
  )
}
