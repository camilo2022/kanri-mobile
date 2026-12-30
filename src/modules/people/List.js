import { useCallback } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import PeopleService from "../../services/people.service";
import Avatar from "../../components/Avatar";
import RecordList, {
  RecordCard,
  useToggleActive,
} from "../../components/RecordList";
import { open } from "../../navigation/params";
import { fileUrl } from "../trademarks/fileUrl";
import { personFilters } from "./filters";

/**
 * Listado de personas (People.js + people/List.js de la web): foto, documento, nombre, nacimiento, teléfono,
 * género y tipo de sangre. La tarjeta abre la hoja con Editar y Desactivar o Activar.
 * El backend permite ordenar por id, document, names, last_names, birth_date, phone... (PersonAllRequest).
 */
const SORTS = [
  { column: "id", label: "ID" },
  { column: "document", label: "Documento" },
  { column: "names", label: "Nombre" },
  { column: "phone", label: "Teléfono" },
];

// La fecha llega como 'AAAA-MM-DD'; se muestra DD/MM/AAAA sin pasar por Date para evitar desfases de zona horaria
export const formatDate = (value) =>
  value ? String(value).slice(0, 10).split("-").reverse().join("/") : null;

export const personFullName = (person) =>
  `${person?.names ?? ""} ${person?.last_names ?? ""}`.trim();

const PersonList = () => {
  const router = useRouter();
  const { can } = useAuth();
  const fetcher = useCallback((params) => PeopleService.all(params), []);
  const toggle = useToggleActive({
    service: PeopleService,
    singular: "Persona",
    feminine: true,
    offNote: "Esta persona ya no podrá acceder al sistema.",
    onNote: "Esta persona volverá a acceder al sistema.",
  });

  const renderItem = (person, open) => (
    <RecordCard
      key={person.id}
      id={person.id}
      inactive={!!person.deleted_at}
      avatar={
        <Avatar
          uri={fileUrl(person.photo?.path)}
          name={person.names}
          size={46}
        />
      }
      name={personFullName(person)}
      detail={[
        person.document ? `${person.document}` : null,
        person.phone ? `Tel. ${person.phone}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      onPress={open}
    />
  );

  const actionsFor = (person, { reload }) => {
    const inactive = !!person.deleted_at;
    const name = personFullName(person);
    return [
      { icon: "clock", label: "Ver historial de cambios", disabled: !person.has_audits || !can("people.audit"), onPress: () => open(router, "/audit_timeline", { path: "/people", permission: "people.audit", id: person.id, title: name }) },
      {
        icon: "edit-2",
        label: "Editar",
        disabled: inactive || !can("people.find") || !can("people.update"),
        onPress: () => open(router, "/people/edit", { id: person.id }),
      },
      inactive
        ? {
            icon: "rotate-ccw",
            label: "Activar persona",
            success: true,
            disabled: !can("people.restore"),
            onPress: () => toggle(person, name, reload),
          }
        : {
            icon: "trash-2",
            label: "Desactivar persona",
            danger: true,
            disabled: !can("people.delete"),
            onPress: () => toggle(person, name, reload),
          },
    ];
  };

  return (
    <RecordList
      action="Listar Personas"
      searchPlaceholder="Buscar persona..."
      fetcher={fetcher}
      listKey="people"
      sorts={SORTS}
      filters={personFilters}
      renderItem={renderItem}
      actionsFor={actionsFor}
      sheetTitle={(person) => personFullName(person)}
      sheetSubtitle={(person) =>
        `Persona #${person.id} · ${person.document ?? "—"}`
      }
      canAdd={can("people.store")}
      addLabel="Agregar Persona"
      onAdd={() => router.push("/people/create")}
    />
  );
};

export default PersonList;
