"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerUsuario } from "@/lib/auth/usuario";
import { crearClienteServidor } from "@/lib/supabase/server";
import { buscarPorCodigo } from "./datos";
import {
  errorNombre,
  esCodigo,
  esUuid,
  normalizarCodigo,
  normalizarNombre,
} from "./validacion";

/*
 * Cada acción vuelve a leer la sesión (obtenerUsuario) y escribe con el
 * cliente del usuario, así que RLS decide qué se puede cambiar: aunque alguien
 * envíe un id ajeno, la base de datos no lo deja.
 */

export interface EstadoAsignacion {
  valores?: { nombre?: string; planilla?: string };
  errores?: { nombre?: string; planilla?: string };
  mensaje?: string;
}

export interface EstadoUnirse {
  codigo?: string;
  error?: string;
}

const ERROR_GENERAL = "No pudimos guardar los cambios. Inténtalo de nuevo.";

function leerAsignacion(formulario: FormData) {
  const nombre = normalizarNombre(formulario.get("nombre"));
  const planilla = formulario.get("planilla");
  const errores: EstadoAsignacion["errores"] = {};
  const eNombre = errorNombre(nombre);
  if (eNombre) errores.nombre = eNombre;
  if (!esUuid(planilla)) errores.planilla = "Elige una planilla.";
  return {
    nombre,
    planilla: esUuid(planilla) ? planilla : "",
    errores,
    valido: Object.keys(errores).length === 0,
  };
}

export async function crearAsignacion(
  _anterior: EstadoAsignacion,
  formulario: FormData,
): Promise<EstadoAsignacion> {
  const usuario = await obtenerUsuario();
  const { nombre, planilla, errores, valido } = leerAsignacion(formulario);
  const valores = { nombre, planilla };
  if (!valido) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("asignacion")
    .insert({ id_usuario: usuario.id, id_planilla: planilla, nombre })
    .select("id_asignacion")
    .single();
  if (error) return { valores, mensaje: ERROR_GENERAL };

  revalidatePath("/asignaciones");
  redirect(`/asignaciones/${data.id_asignacion}`);
}

export async function editarAsignacion(
  _anterior: EstadoAsignacion,
  formulario: FormData,
): Promise<EstadoAsignacion> {
  await obtenerUsuario();
  const id = formulario.get("id");
  const { nombre, planilla, errores, valido } = leerAsignacion(formulario);
  const valores = { nombre, planilla };
  if (!esUuid(id)) return { valores, mensaje: ERROR_GENERAL };
  if (!valido) return { valores, errores };

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("asignacion")
    .update({ nombre, id_planilla: planilla })
    .eq("id_asignacion", id)
    .select("id_asignacion");
  if (error) {
    // Lo lanza el trigger asignacion_planilla_fija.
    if (error.message.includes("no puede cambiar de planilla"))
      return {
        valores,
        errores: {
          planilla:
            "La asignación ya tiene horarios, así que no puede cambiar de planilla.",
        },
      };
    return { valores, mensaje: ERROR_GENERAL };
  }
  if (data.length === 0)
    return {
      valores,
      mensaje: "Solo el encargado puede editar la asignación.",
    };

  revalidatePath("/asignaciones");
  redirect(`/asignaciones/${id}`);
}

export async function eliminarAsignacion(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const id = formulario.get("id");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("asignacion")
    .delete()
    .eq("id_asignacion", id);
  if (error) throw new Error("No se pudo eliminar la asignación");

  revalidatePath("/asignaciones");
  redirect("/asignaciones");
}

export async function unirse(
  _anterior: EstadoUnirse,
  formulario: FormData,
): Promise<EstadoUnirse> {
  await obtenerUsuario();
  const codigo = normalizarCodigo(formulario.get("codigo"));
  if (!esCodigo(codigo))
    return {
      codigo,
      error: "El código tiene 8 caracteres, letras de la A a la F y números.",
    };

  // Si ya la ve (es el encargado o ya participa), solo se abre.
  let id = await buscarPorCodigo(codigo);
  if (!id) {
    const supabase = await crearClienteServidor();
    const { error } = await supabase.rpc("unirse_asignacion", {
      p_codigo: codigo,
    });
    if (error) {
      if (error.message.includes("Código no válido"))
        return { codigo, error: "No existe una asignación con ese código." };
      return { codigo, error: "No pudimos unirte. Inténtalo de nuevo." };
    }
    id = await buscarPorCodigo(codigo);
    if (!id) return { codigo, error: "No pudimos unirte. Inténtalo de nuevo." };
  }

  revalidatePath("/asignaciones");
  redirect(`/asignaciones/${id}`);
}

export async function salirDeAsignacion(formulario: FormData): Promise<void> {
  const usuario = await obtenerUsuario();
  const id = formulario.get("id");
  if (!esUuid(id)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("seleccion")
    .delete()
    .eq("id_asignacion", id)
    .eq("id_usuario", usuario.id);
  if (error) throw new Error("No se pudo salir de la asignación");

  revalidatePath("/asignaciones");
  redirect("/asignaciones");
}

export async function quitarParticipante(formulario: FormData): Promise<void> {
  await obtenerUsuario();
  const idSeleccion = formulario.get("seleccion");
  if (!esUuid(idSeleccion)) return;

  const supabase = await crearClienteServidor();
  const { error } = await supabase
    .from("seleccion")
    .delete()
    .eq("id_seleccion", idSeleccion);
  if (error) throw new Error("No se pudo quitar al participante");

  refresh();
}
