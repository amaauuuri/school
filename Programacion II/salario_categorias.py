print("CALCULAR SALARIO")

salario_hora = float(input("Ingresa tu salario por hora: "))
horas_dia = float(input("Ingresa las horas que trabajas al día: "))
dias_semana = float(input("Ingresa los días que trabajas a la semana: "))

salario_dia = salario_hora * horas_dia
salario_semana = salario_dia * dias_semana
salario_quincena = salario_semana * 2
salario_mes = salario_semana * 4

print("Salario por día:", salario_dia)
print("Salario por semana:", salario_semana)
print("Salario por quincena:", salario_quincena)
print("Salario por mes:", salario_mes)