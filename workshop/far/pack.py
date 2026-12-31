# the far skies and the cloud puffs, made small
from PIL import Image
for w in ('canyon','rockies','redrock','slick'): Image.open(f'out/{w}.ppm').save(f'../../sky/{w}.webp',quality=82,method=6)
for t in 'ab': Image.open(f'out/puff.{t}.ppm').save(f'../../sky/puff.{t}.webp',quality=86,method=6)
