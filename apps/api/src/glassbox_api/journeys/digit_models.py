"""What the digits journey's stations return. Images travel as base64 bytes, one per pixel."""

from typing import Literal

from pydantic import Field

from glassbox_api.journeys.models import Histogram
from glassbox_api.tracing.models import ResponseModel

IMAGE = "28x28 pixels as base64 bytes, row by row: 0 is paper, 255 is ink."


class DigitImage(ResponseModel):
    label: int = Field(ge=0, le=9, description="The digit the writer meant.")
    pixels: str = Field(description=IMAGE)


class DigitsDataStation(ResponseModel):
    kind: Literal["digits_data"] = "digits_data"
    train_images: int
    test_images: int
    per_digit: list[int] = Field(description="Training images of each digit, 0 to 9.")
    samples: list[DigitImage]
    example: DigitImage = Field(description="One digit, to show as the numbers the network reads.")
    ink_histogram: Histogram = Field(description="How dark the inked (non-zero) pixels are.")
    blank_fraction: float = Field(description="Share of all pixels that are pure paper (0).")


class DigitsPrepareStation(ResponseModel):
    kind: Literal["digits_prepare"] = "digits_prepare"
    example: DigitImage
    mean_digits: list[str] = Field(description="The average training image of each digit.")
    pixel_spread: str = Field(
        description="How much each pixel varies across the training images (brightest = most)."
    )
    unused_pixels: int = Field(description="Pixels that are blank in every training image.")
    train_per_digit: list[int]
    test_per_digit: list[int]


class Layer(ResponseModel):
    name: str
    shape: list[int]
    parameters: int
    description: str


class DigitsNetworkStation(ResponseModel):
    kind: Literal["digits_network"] = "digits_network"
    layers: list[Layer]
    parameters: int
    example: DigitImage
    filters: list[list[float]] = Field(description="The 8 trained 3x3 filters, row by row.")
    feature_maps: list[str] = Field(description="What each filter found: 26x26, base64 bytes.")
    pooled_maps: list[str] = Field(description="After 2x2 max-pooling: 13x13, base64 bytes.")
    feature_max: float
    probabilities: list[float]
    predicted: int


class TrainCheckpoint(ResponseModel):
    step: int = Field(description="Batches seen so far.")
    epoch: int
    train_loss: float
    test_loss: float
    accuracy: float = Field(description="Share of the 1,000 test digits read correctly.")
    filters: list[list[float]]


class DigitsTrainStation(ResponseModel):
    kind: Literal["digits_train"] = "digits_train"
    epochs: int
    learning_rate: float
    batch_size: int
    batches_per_epoch: int
    initial_filters: list[list[float]]
    initial_accuracy: float = Field(
        description="Share of the test digits read correctly before any training."
    )
    checkpoints: list[TrainCheckpoint]


class Mistake(ResponseModel):
    image: DigitImage
    predicted: int
    confidence: float


class DigitsEvaluateStation(ResponseModel):
    kind: Literal["digits_evaluate"] = "digits_evaluate"
    accuracy: float
    baseline_accuracy: float = Field(description="Guessing: one digit in ten.")
    test_loss: float
    confusion: list[list[int]] = Field(description="Rows: the true digit. Columns: what was read.")
    per_digit: list[float]
    mistakes: list[Mistake] = Field(description="The mistakes it was most sure about.")


class DigitsPredictStation(ResponseModel):
    kind: Literal["digits_predict"] = "digits_predict"
    examples: list[DigitImage] = Field(description="One test digit of each kind, to try.")
