import numpy as np

print("Matriz a:")
A = np.array([[int(input(f"A[{i+1},{j+1}]: ")) for j in range(2)] for i in range(2)])

print("\nmatriz b:")
B = np.array([[int(input(f"B[{i+1},{j+1}]: ")) for j in range(2)] for i in range(2)])

print("\nResultado:")
print(A - B)