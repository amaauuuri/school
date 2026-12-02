import sys

# --- CATALOGO DE AULAS TIPO ITPUEBLA ---
AULAS_ITP = [
    "K-1", "K-2", "K-3", "K-4", "K-5", 
    "LC-1 (Lab. Computación)", "LC-2 (Lab. Redes)", 
    "CB-1 (Ciencias Básicas)", "M-1 (Ing. Industrial)", "Auditorio"
]

DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']


# --- FUNCIONES DE VALIDACION Y CAPTURA ---
def leer_texto(msg, obligatorio=True):
    while True:
        val = input(f"-> {msg}: ").strip()
        if val or not obligatorio:
            return val
        print("Escribe algo valido, no lo dejes en blanco.")

def leer_num(msg, min_v=0, max_v=100):
    while True:
        try:
            val = int(input(f"-> {msg}: ").strip())
            if min_v <= val <= max_v:
                return val
            print(f"Ingresa un numero entre {min_v} y {max_v}.")
        except ValueError:
            print("Metiste un dato que no es numero, intenta de nuevo.")

def seleccionar_menu(titulo, opciones):
    print(f"\n--- {titulo.upper()} ---")
    for idx, opt in enumerate(opciones, 1):
        print(f" {idx}. {opt}")
    print("-" * 30)
    return leer_num("Elige una opcion", 1, len(opciones))


# --- CLASE PRINCIPAL ---
class SistemaHorarioDocente:
    def __init__(self):
        self.docente = None
        self.materias = []

    def registrar_docente(self):
        print("\n--- DATOS DEL DOCENTE ---")
        nombre = leer_texto("Nombre del profe")
        horas = leer_num("Cuantas horas tiene que dar a la semana", min_v=1, max_v=40)
        mats = leer_texto("Materias que puede dar (separadas por coma)")
        
        self.docente = {
            'nombre': nombre,
            'horas_meta': horas,
            'materias_permitidas': [m.strip().title() for m in mats.split(',') if m.strip()]
        }
        print("Listo, datos del profe guardados.")

    def calcular_horas_asignadas(self):
        return sum((m['h_fin'] - m['h_ini']) * len(m['dias']) for m in self.materias)

    def agregar_materia(self):
        print("\n--- AGREGAR MATERIA ---")
        nombre = leer_texto("Nombre de la materia").title()

        if any(m['nombre'].lower() == nombre.lower() for m in self.materias):
            print("Esa materia ya la habias metido antes.")
            return

        print("\nDias que se imparte:")
        for idx, dia in enumerate(DIAS_SEMANA, 1):
            print(f" {idx}. {dia}")
        dias_idx = leer_texto("Pon los numeros de los dias separados por coma (ej: 1,3,5)")
        
        dias_sel = []
        for i in dias_idx.split(','):
            if i.strip().isdigit() and 1 <= int(i.strip()) <= 5:
                d = DIAS_SEMANA[int(i.strip()) - 1]
                if d not in dias_sel: dias_sel.append(d)

        if not dias_sel:
            print("No seleccionaste ningun dia valido.")
            return

        h_ini = leer_num("Hora a la que empieza (formato 24h, ej: 7)", 7, 21)
        h_fin = leer_num(f"Hora a la que acaba ({h_ini+1} a 22)", h_ini + 1, 22)

        for m in self.materias:
            if set(m['dias']).intersection(set(dias_sel)):
                if h_ini < m['h_fin'] and h_fin > m['h_ini']:
                    print(f"Ese horario se empalma con '{m['nombre']}'. Checalo bien.")
                    return

        aula_opt = seleccionar_menu("Aulas ITPuebla", AULAS_ITP + ["Otra/Personalizada"])
        aula = AULAS_ITP[aula_opt - 1] if aula_opt <= len(AULAS_ITP) else leer_texto("Escribe el nombre del aula")

        self.materias.append({'nombre': nombre, 'dias': dias_sel, 'h_ini': h_ini, 'h_fin': h_fin, 'aula': aula})
        print(f"Quedo registrada '{nombre}' en el aula [{aula}].")

    def dar_baja_materia(self):
        print("\n--- QUITAR MATERIA ---")
        if not self.materias:
            print("Todavia no hay materias en el horario.")
            return

        for idx, m in enumerate(self.materias, 1):
            print(f" {idx}. {m['nombre']} ({', '.join(m['dias'])})")
        
        opt = leer_num("Que materia quieres borrar", 1, len(self.materias))
        eliminada = self.materias.pop(opt - 1)
        print(f"Se quito '{eliminada['nombre']}' del horario.")

    def ver_horario(self):
        docente_nom = self.docente['nombre'] if self.docente else "Sin asignar"
        print("\n" + "=" * 55)
        print(f" HORARIO DE CLASES | DOCENTE: {docente_nom.upper()}")
        print("=" * 55)

        for dia in DIAS_SEMANA:
            print(f"\n >> {dia.upper()}")
            mats_dia = [m for m in self.materias if dia in m['dias']]
            
            if not mats_dia:
                print("    (Sin clases)")
            else:
                mats_dia.sort(key=lambda x: x['h_ini'])
                for m in mats_dia:
                    dur = m['h_fin'] - m['h_ini']
                    print(f"    {m['h_ini']:02d}:00 - {m['h_fin']:02d}:00 hrs ({dur}h) | {m['nombre']:<22} | Aula: {m['aula']}")

        h_asig = self.calcular_horas_asignadas()
        h_meta = self.docente['horas_meta'] if self.docente else 0
        print("\n" + "=" * 55)
        print(f" RESUMEN: {h_asig} hrs cubiertas | Meta: {h_meta} hrs | Faltan: {max(0, h_meta - h_asig)} hrs")
        print("=" * 55)

    def menu_principal(self):
        while True:
            opt = seleccionar_menu("Menu Principal", [
                "Ver horario completo", 
                "Agregar materia", 
                "Quitar materia", 
                "Registrar / Configurar docente", 
                "Salir"
            ])

            if opt == 1: self.ver_horario()
            elif opt == 2: self.agregar_materia()
            elif opt == 3: self.dar_baja_materia()
            elif opt == 4: self.registrar_docente()
            elif opt == 5:
                print("\nCamara, nos vemos.")
                break

if __name__ == "__main__":
    app = SistemaHorarioDocente()
    app.menu_principal()