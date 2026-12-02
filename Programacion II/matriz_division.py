import numpy as np

print("matriz a:")
A = np.array([[int(input(f"A[{i+1},{j+1}]: ")) for j in range(3)] for i in range(3)])

print("\nMatriz b:")
B = np.array([[int(input(f"B[{i+1},{j+1}]: ")) for j in range(3)] for i in range(3)])

print("\nMatriz C:")
C = np.array([[int(input(f"C[{i+1},{j+1}]: ")) for j in range(3)] for i in range(3)])

print("\nResultado de la div :")
print(A + B + C)