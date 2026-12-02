import math

print("Area del triangulo")
base = int(input ("Ingresa la base :"))
altura = int (input ("Ingresa la altura:"))
area = (base * altura) / 2
print (f"{area}")

print("Area del circulo")
radio = int(input ("Ingresa la radio:"))
area = (math.pi ** (radio**2)) 
print (f"{area}")

print("Area del rectangulo")
base = int (input ("Ingresa la base: "))
altura = int (input ("Ingresa la altura: "))
area = (base * altura)
print(f"{area}")