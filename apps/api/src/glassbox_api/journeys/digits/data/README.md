# Digits data

`mnist_subset.npz` is a balanced sample of the MNIST database of handwritten digits: 600 training and
100 test images of each digit (7,000 in all), picked with a fixed seed (1998) from the original
training and test sets. Arrays: `x_train` (6000×28×28, uint8), `y_train`, `x_test` (1000×28×28),
`y_test`.

- **Source:** Y. LeCun, C. Cortes and C. J. C. Burges, *The MNIST database of handwritten digits*,
  from the files mirrored at `ossci-datasets.s3.amazonaws.com/mnist/` (SHA-256 of
  `train-images-idx3-ubyte.gz`: `440fcabf…3609`).
- **License:** MNIST is distributed under Creative Commons Attribution-Share Alike 3.0; this sample is
  shared under the same terms. The rest of the repository is MIT.
