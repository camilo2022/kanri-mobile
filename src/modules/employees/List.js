import { useCallback } from "react";
import { useRouter } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import EmployeesService from "../../services/employees.service";
import Avatar from "../../components/Avatar";
import RecordList, {
  RecordCard,
  useToggleActive,
} from "../../components/RecordList";
import { open } from "../../navigation/params";
import { canAny } from "../../utils/listPermissions";
import { personFullName } from "../people/List";
import { fileUrl } from "../trademarks/fileUrl";

/**
 * Listado de empleados (Employees.js + employees/List.js de la web): foto, documento, nombre, área y cargo.
 * La tarjeta abre la hoja con Editar, Visualizar, lo que se le asigna (sedes, zonas, sucursales, bodegas y marcas) y
 * Desactivar o Activar.
 * El backend permite ordenar por id, start_date, end_date... (EmployeeAllRequest).
 */
const SORTS = [
  { column: "id", label: "ID" },
  { column: "start_date", label: "Fecha de inicio" },
  { column: "end_date", label: "Fecha de fin" },
];

// Lo que se le asigna a un empleado: cada acción con los permisos de sus propias rutas (basta uno)
const ASSIGNMENTS = [
  { path: "headquarters", icon: "home", label: "Sedes", permissions: ["employees.headquarter.assign", "employees.headquarter.remove"] },
  { path: "zoning", icon: "map", label: "Zonas y subzonas", permissions: ["employees.zoning.assign", "employees.zoning.remove"] },
  { path: "branches", icon: "map-pin", label: "Sucursales a cargo", permissions: ["branches.employee.assign", "branches.employee.remove"] },
  { path: "warehouses", icon: "archive", label: "Bodegas", permissions: ["employees.warehouse.assign", "employees.warehouse.remove"] },
  { path: "trademarks", icon: "tag", label: "Marcas", permissions: ["employees.trademark.assign", "employees.trademark.remove"] },
];

const EmployeeList = () => {
  const router = useRouter();
  const { can } = useAuth();
  const fetcher = useCallback((params) => EmployeesService.all(params), []);
  const toggle = useToggleActive({
    service: EmployeesService,
    singular: "Empleado",
    offNote: "Este empleado ya no podrá acceder al sistema.",
    onNote: "Este empleado volverá a acceder al sistema.",
  });

  const renderItem = (employee, open) => {
    const person = employee.person;
    return (
      <RecordCard
        key={employee.id}
        id={employee.id}
        inactive={!!employee.deleted_at}
        avatar={
          <Avatar
            uri={fileUrl(person?.photo?.path)}
            name={person?.names}
            size={46}
          />
        }
        name={personFullName(person)}
        detail={[
          person?.document ? `${person.document}` : null,
          employee.position?.name,
        ]
          .filter(Boolean)
          .join(" · ")}
        tags={[
          { label: "Área", value: employee.position?.area?.[0]?.name },
          { label: "Puesto de trabajo", value: employee.workstation?.name },
        ]}
        onPress={open}
      />
    );
  };

  const actionsFor = (employee, { reload }) => {
    const inactive = !!employee.deleted_at;
    const name = personFullName(employee.person);
    return [
      { icon: "clock", label: "Ver historial de cambios", disabled: !employee.has_audits || !can("employees.audit"), onPress: () => open(router, "/audit_timeline", { path: "/employees", permission: "employees.audit", id: employee.id, title: name }) },
      {
        icon: "edit-2",
        label: "Editar",
        disabled:
          inactive || !can("employees.find") || !can("employees.update"),
        onPress: () => open(router, "/employees/edit", { id: employee.id }),
      },
      {
        icon: "eye",
        label: "Visualizar",
        disabled: inactive || !can("employees.find"),
        onPress: () => open(router, "/employees/view", { id: employee.id }),
      },
      ...ASSIGNMENTS.map(({ path, icon, label, permissions }) => ({
        icon,
        label,
        disabled: inactive || !can("employees.find") || !canAny(can, permissions),
        onPress: () => open(router, `/employees/${path}`, { id: employee.id }),
      })),
      inactive
        ? {
            icon: "rotate-ccw",
            label: "Activar empleado",
            success: true,
            disabled: !can("employees.restore"),
            onPress: () => toggle(employee, name, reload),
          }
        : {
            icon: "trash-2",
            label: "Desactivar empleado",
            danger: true,
            disabled: !can("employees.delete"),
            onPress: () => toggle(employee, name, reload),
          },
    ];
  };

  return (
    <RecordList
      action="Listar Empleados"
      searchPlaceholder="Buscar empleado..."
      fetcher={fetcher}
      listKey="employees"
      sorts={SORTS}
      renderItem={renderItem}
      actionsFor={actionsFor}
      sheetTitle={(employee) => personFullName(employee.person)}
      sheetSubtitle={(employee) =>
        `Empleado #${employee.id} · ${employee.position?.name ?? "Sin cargo"}`
      }
      canAdd={can("employees.store")}
      addLabel="Agregar Empleado"
      onAdd={() => router.push("/employees/create")}
    />
  );
};

export default EmployeeList;
