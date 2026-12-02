import numpy as np

print("Matriz A:")
A = np.array([[int(input(f"A[{i+1},{j+1}]: ")) for j in range(2)] for i in range(2)])

print("\nMatriz B:")
B = np.array([[int(input(f"B[{i+1},{j+1}]: ")) for j in range(2)] for i in range(2)])

print("\nResultado (mltiplicacion elemento a elemento):")
print(A * B)