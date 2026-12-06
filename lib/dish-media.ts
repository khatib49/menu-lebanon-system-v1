import type { DishModel3d, DishPhoto } from "./types";

/**
 * Photos and 3D plates of the sample dishes. Photos are from Wikimedia Commons under the licences listed
 * (credited in the menu); the 3D plates are made from them with scripts/photo-dish-model.py.
 * Replace them with the restaurant's own photos and scans from the dashboard.
 */
export const dishMedia: Record<string, { photo?: DishPhoto; model3d?: DishModel3d }> = {
  "hummus": {
    "photo": {
      "url": "/photos/hummus.jpg",
      "credit": {
        "author": "Benoît Prieur",
        "license": "CC0",
        "source": "https://commons.wikimedia.org/wiki/File:Carousel_Restaurant_Hollywood_July_2022_Hummus.JPG"
      }
    },
    "model3d": {
      "glb": "/models/hummus.glb"
    }
  },
  "tabbouleh": {
    "photo": {
      "url": "/photos/tabbouleh.jpg",
      "credit": {
        "author": "cyclonebill",
        "license": "CC BY-SA 2.0",
        "source": "https://commons.wikimedia.org/wiki/File:Flickr_-_cyclonebill_-_Tabbouleh.jpg"
      }
    }
  },
  "fattoush": {
    "photo": {
      "url": "/photos/fattoush.jpg",
      "credit": {
        "author": "Wikimedia Commons",
        "license": "Public domain",
        "source": "https://commons.wikimedia.org/wiki/File:Fattoush.JPG"
      }
    },
    "model3d": {
      "glb": "/models/fattoush.glb"
    }
  },
  "moutabal": {
    "photo": {
      "url": "/photos/moutabal.jpg",
      "credit": {
        "author": "Miansari66",
        "license": "CC0",
        "source": "https://commons.wikimedia.org/wiki/File:Moutabel.JPG"
      }
    },
    "model3d": {
      "glb": "/models/moutabal.glb"
    }
  },
  "kibbeh": {
    "photo": {
      "url": "/photos/kibbeh.jpg",
      "credit": {
        "author": "Bazel",
        "license": "CC BY-SA 3.0",
        "source": "https://commons.wikimedia.org/wiki/File:Kibbeh3.jpg"
      }
    }
  },
  "batata-harra": {
    "photo": {
      "url": "/photos/batata-harra.jpg",
      "credit": {
        "author": "Vimkay",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Potatoes_coated_with_spices_and_fried_in_an_air-fryer.jpg"
      }
    }
  },
  "sambousek": {
    "photo": {
      "url": "/photos/sambousek.jpg",
      "credit": {
        "author": "Charles Haynes from Hobart, Australia",
        "license": "CC BY-SA 2.0",
        "source": "https://commons.wikimedia.org/wiki/File:Sambousek_(4009290205).jpg"
      }
    }
  },
  "zaatar": {
    "photo": {
      "url": "/photos/zaatar.jpg",
      "credit": {
        "author": "Contrapunctus-1",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Za%27atar_with_labneh_manakish_at_Agasi,_Lajpat_Nagar,_Delhi_(2025-08-13).jpg"
      }
    },
    "model3d": {
      "glb": "/models/zaatar.glb"
    }
  },
  "cheese-manousheh": {
    "photo": {
      "url": "/photos/cheese-manousheh.jpg",
      "credit": {
        "author": "Contrapunctus-1",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Za%27atar_with_cheese_manakish_at_Agasi,_Lajpat_Nagar,_Delhi_(2025-10-04).jpg"
      }
    },
    "model3d": {
      "glb": "/models/cheese-manousheh.glb"
    }
  },
  "lahm-baajine": {
    "photo": {
      "url": "/photos/lahm-baajine.jpg",
      "credit": {
        "author": "Garrett Ziegler",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Ac%C4%B1l%C4%B1_Lahmacun.jpg"
      }
    }
  },
  "mixed-grill": {
    "photo": {
      "url": "/photos/mixed-grill.jpg",
      "credit": {
        "author": "Miansari66",
        "license": "CC0",
        "source": "https://commons.wikimedia.org/wiki/File:Shish_Taouk.JPG"
      }
    },
    "model3d": {
      "glb": "/models/mixed-grill.glb"
    }
  },
  "shish-taouk": {
    "photo": {
      "url": "/photos/shish-taouk.jpg",
      "credit": {
        "author": "E4024",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:%C5%9Ei%C5%9F_tavuk_(or_tavuk_%C5%9Fi%C5%9F).jpg"
      }
    }
  },
  "kafta": {
    "photo": {
      "url": "/photos/kafta.jpg",
      "credit": {
        "author": "Daderot",
        "license": "CC0",
        "source": "https://commons.wikimedia.org/wiki/File:Kafta_shish_kebab_and_grilled_vegetables_on_salad_-_Cambridge,_MA.jpg"
      }
    },
    "model3d": {
      "glb": "/models/kafta.glb"
    }
  },
  "shawarma-chicken": {
    "photo": {
      "url": "/photos/shawarma-chicken.jpg",
      "credit": {
        "author": "Andy Li",
        "license": "CC0",
        "source": "https://commons.wikimedia.org/wiki/File:Handmade_Chicken_Shawarma_Wrap_-_Lavash.jpg"
      }
    }
  },
  "falafel": {
    "photo": {
      "url": "/photos/falafel.jpg",
      "credit": {
        "author": "やましこ",
        "license": "CC BY-SA 2.0",
        "source": "https://commons.wikimedia.org/wiki/File:Falafel_(49728839526).jpg"
      }
    }
  },
  "knefeh": {
    "photo": {
      "url": "/photos/knefeh.jpg",
      "credit": {
        "author": "Kateoong",
        "license": "CC BY 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Knafeh_from.png"
      }
    },
    "model3d": {
      "glb": "/models/knefeh.glb"
    }
  },
  "mouhalabieh": {
    "photo": {
      "url": "/photos/mouhalabieh.jpg",
      "credit": {
        "author": "Jktab",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Mhallabiyyeh_(Arabic_milk_pudding).jpg"
      }
    }
  },
  "lemonade": {
    "photo": {
      "url": "/photos/lemonade.jpg",
      "credit": {
        "author": "Yallayallaletsgo",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Limonana.png"
      }
    }
  },
  "ayran": {
    "photo": {
      "url": "/photos/ayran.jpg",
      "credit": {
        "author": "E4024",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Ayran_in_a_beer_glass.jpg"
      }
    }
  },
  "coffee": {
    "photo": {
      "url": "/photos/coffee.jpg",
      "credit": {
        "author": "Garrett Ziegler",
        "license": "CC BY-SA 4.0",
        "source": "https://commons.wikimedia.org/wiki/File:Turkish_Coffee_with_Crema.jpg"
      }
    }
  }
};
