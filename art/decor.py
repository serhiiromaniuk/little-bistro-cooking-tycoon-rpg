"""Small purchased equipment for the decor atlas."""
from food import block, prism


def pro_knife():
    # Blade and handle lie flat on the near edge of the cutting board.
    prism([(-15, -2), (3, -2), (3, 2), (-10, 2), (-15, 0)], 0.4, 0.7, '#C9D6D5')
    block(8, 0, 1.0, 10, 3.4, 1.8, '#49372D', bevel=0.7)
    block(4, 0, 1.3, 1.2, 3.6, 1.8, '#A89067', bevel=0.2)


DECOR = {'pro-knife': (pro_knife, (38, 18), (19, 9))}
