print("PROMEDIO DE 3 MATERIAS")

materia1 = float(input("Calificación de taller de base: "))
materia2 = float(input("Calificación de Programación 2: "))
materia3 = float(input("Calificación de Redes de computo: "))

promedio = (materia1 + materia2 + materia3) / 3

print("Promedio:", promedio)

if promedio >= 70 and promedio <= 100:
    print("APROBADO")
elif promedio >= 0 and promedio < 70:
    print("REPROBADO")
else:
    print("NA")