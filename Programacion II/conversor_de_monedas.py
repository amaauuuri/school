print("CONVERSOR A PESOS MEXICANOS")

for i in range(5):

    cantidad = float(input("Ingresa la cantidad: "))

    print("1. Dólares")
    print("2. Euros")
    print("3. Libras")
    print("4. Yenes")

    opcion = int(input("Elige una opción: "))

    if opcion == 1:
        pesos = cantidad * 17
        print("Pesos mexicanos:", round(pesos, 2))

    elif opcion == 2:
        pesos = cantidad * 19.63
        print("Pesos mexicanos:", round(pesos, 2))

    elif opcion == 3:
        pesos = cantidad * 23
        print("Pesos mexicanos:", round(pesos, 2))

    elif opcion == 4:
        pesos = cantidad * 0.12
        print("Pesos mexicanos:", round(pesos, 2))

    else:
        print("Opción no válida")
