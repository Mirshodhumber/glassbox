# Picture machine data

Two trained models, one per recipe, written by `scripts/train_picture_models.py`:

- `2020/` names the static that was added (Ho, Jain and Abbeel, 2020).
- `2024/` names the direction from the picture to the static (flow matching, as in Stable Diffusion 3 and
  FLUX.1).

Each folder has `weights.npz` (734,992 weights as float32) and `training.json` (settings, checkpoints with test
loss and the drawings saved during training, and how many of 100 drawings come out at each number of stops).

Both learned from the digits journey's MNIST sample (`../../digits/data`), shared under CC BY-SA 3.0.
