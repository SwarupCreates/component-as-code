import type { SvgGraphic } from '../../playground/types';

export const LANTERN_ARTWORK_GRAPHIC: SvgGraphic = {
  "name": "Lantern Artwork",
  "style": "outlined",
  "filled": false,
  "sourceKind": "svg",
  "viewBox": "0 0 252 346",
  "paths": [
    "M166.323 246.6H84.8551C84.2125 246.6 83.7367 246.002 83.8805 245.376L95.3045 195.6L97.4214 186.376C97.5257 185.922 97.93 185.6 98.3961 185.6H151.779C152.239 185.6 152.64 185.914 152.75 186.36L155.028 195.6L167.294 245.36C167.449 245.991 166.972 246.6 166.323 246.6Z",
    "M124.099 62.5996C124.398 62.5997 124.666 62.7314 124.849 62.9395C125.033 62.7315 125.3 62.5996 125.599 62.5996H177.483C178.226 62.5996 178.71 63.3811 178.379 64.0459L141.01 139.039C140.839 139.382 140.486 139.597 140.103 139.593L125.589 139.434C125.294 139.43 125.03 139.298 124.849 139.093C124.669 139.299 124.405 139.43 124.11 139.434L109.596 139.593C109.212 139.597 108.86 139.382 108.689 139.039L71.3202 64.0459C70.9889 63.3811 71.472 62.5997 72.2147 62.5996H124.099Z",
    "M139.6 172.6V202.6",
    "M137.6 201.6H141.6V215.6C141.6 216.704 140.704 217.6 139.6 217.6V217.6C138.495 217.6 137.6 216.704 137.6 215.6V201.6Z",
    "M102.6 187.6L121.448 195.521C121.571 195.573 121.702 195.6 121.836 195.6H130.933C131.077 195.6 131.219 195.569 131.35 195.509L148.6 187.6",
    "M154.373 187.6H95.8097C95.1818 187.6 94.7093 187.028 94.8276 186.411L103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288L155.352 186.398C155.48 187.018 155.006 187.6 154.373 187.6Z",
    "M103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288M103.1 143.288L94.8276 186.411C94.7093 187.028 95.1818 187.6 95.8097 187.6H154.373C155.006 187.6 155.48 187.018 155.352 186.398L146.47 143.288M103.1 143.288H146.47",
    "M149.659 241.6C152.94 241.6 155.6 244.259 155.6 247.54V247.54C155.6 247.573 155.573 247.6 155.54 247.6L95.659 247.6C95.6262 247.6 95.5996 247.573 95.5996 247.54V247.54C95.5996 244.259 98.2593 241.6 101.54 241.6L149.659 241.6Z",
    "M142.659 235.6C145.94 235.6 148.6 238.259 148.6 241.54V241.54C148.6 241.573 148.573 241.6 148.54 241.6L102.659 241.6C102.626 241.6 102.6 241.573 102.6 241.54V241.54C102.6 238.259 105.259 235.6 108.54 235.6L142.659 235.6Z"
  ],
  "nodes": [
    {
      "tag": "g",
      "attrs": {
        "fill": "none"
      },
      "children": [
        {
          "tag": "defs",
          "attrs": {},
          "children": [
            {
              "tag": "filter",
              "attrs": {
                "id": "_R_0_-lantern-lower-halo",
                "x": "-0.000389099",
                "y": "93.9996",
                "width": "251.2",
                "height": "251.2",
                "filterUnits": "userSpaceOnUse",
                "colorInterpolationFilters": "sRGB"
              },
              "children": [
                {
                  "tag": "feGaussianBlur",
                  "attrs": {
                    "in": "SourceGraphic",
                    "stdDeviation": "39.3"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "filter",
              "attrs": {
                "id": "_R_0_-lantern-upper-halo",
                "x": "9.99961",
                "y": "-0.000389099",
                "width": "229.2",
                "height": "229.2",
                "filterUnits": "userSpaceOnUse",
                "colorInterpolationFilters": "sRGB"
              },
              "children": [
                {
                  "tag": "feGaussianBlur",
                  "attrs": {
                    "in": "SourceGraphic",
                    "stdDeviation": "39.3"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "filter",
              "attrs": {
                "id": "_R_0_-lantern-downlight-blur",
                "x": "69.1545",
                "y": "170.9",
                "width": "112.869",
                "height": "90.4",
                "filterUnits": "userSpaceOnUse",
                "colorInterpolationFilters": "sRGB"
              },
              "children": [
                {
                  "tag": "feGaussianBlur",
                  "attrs": {
                    "in": "SourceGraphic",
                    "stdDeviation": "7.35"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "filter",
              "attrs": {
                "id": "_R_0_-lantern-uplight-blur",
                "x": "35.2139",
                "y": "26.5996",
                "width": "179.271",
                "height": "148.993",
                "filterUnits": "userSpaceOnUse",
                "colorInterpolationFilters": "sRGB"
              },
              "children": [
                {
                  "tag": "feGaussianBlur",
                  "attrs": {
                    "in": "SourceGraphic",
                    "stdDeviation": "12"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "filter",
              "attrs": {
                "id": "_R_0_-lantern-bulb-blur",
                "x": "98.0996",
                "y": "137.1",
                "width": "55",
                "height": "55",
                "filterUnits": "userSpaceOnUse",
                "colorInterpolationFilters": "sRGB"
              },
              "children": [
                {
                  "tag": "feGaussianBlur",
                  "attrs": {
                    "in": "SourceGraphic",
                    "stdDeviation": "5.75"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "linearGradient",
              "attrs": {
                "id": "_R_0_-lantern-downlight",
                "x1": "125.6",
                "y1": "185.6",
                "x2": "125.6",
                "y2": "246.6",
                "gradientUnits": "userSpaceOnUse"
              },
              "children": [
                {
                  "tag": "stop",
                  "attrs": {
                    "stopColor": "#FFC779"
                  },
                  "children": []
                },
                {
                  "tag": "stop",
                  "attrs": {
                    "offset": "0.92844",
                    "stopColor": "#FFC779",
                    "stopOpacity": "0"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "radialGradient",
              "attrs": {
                "id": "_R_0_-lantern-uplight",
                "cx": "0",
                "cy": "0",
                "r": "1",
                "gradientUnits": "userSpaceOnUse",
                "gradientTransform": "translate(125.214 134.1) rotate(-90) scale(71.5 64.9462)"
              },
              "children": [
                {
                  "tag": "stop",
                  "attrs": {
                    "stopColor": "#FFC779"
                  },
                  "children": []
                },
                {
                  "tag": "stop",
                  "attrs": {
                    "offset": "0.92844",
                    "stopColor": "#FFC779",
                    "stopOpacity": "0"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "linearGradient",
              "attrs": {
                "id": "_R_0_-lantern-stem-light",
                "x1": "126.6",
                "y1": "185.6",
                "x2": "126.6",
                "y2": "235.6",
                "gradientUnits": "userSpaceOnUse"
              },
              "children": [
                {
                  "tag": "stop",
                  "attrs": {
                    "stopColor": "#FFC362"
                  },
                  "children": []
                },
                {
                  "tag": "stop",
                  "attrs": {
                    "offset": "1",
                    "stopColor": "#793C25"
                  },
                  "children": []
                }
              ]
            }
          ]
        },
        {
          "tag": "g",
          "attrs": {
            "id": "lantern-glow"
          },
          "children": [
            {
              "tag": "g",
              "attrs": {
                "filter": "url(#_R_0_-lantern-lower-halo)"
              },
              "children": [
                {
                  "tag": "circle",
                  "attrs": {
                    "cx": "125.6",
                    "cy": "219.6",
                    "r": "47",
                    "fill": "#FFC573"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "g",
              "attrs": {
                "filter": "url(#_R_0_-lantern-upper-halo)"
              },
              "children": [
                {
                  "tag": "circle",
                  "attrs": {
                    "cx": "124.6",
                    "cy": "114.6",
                    "r": "36",
                    "fill": "#FFC573"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "g",
              "attrs": {
                "filter": "url(#_R_0_-lantern-downlight-blur)"
              },
              "children": [
                {
                  "tag": "path",
                  "attrs": {
                    "d": "M166.323 246.6H84.8551C84.2125 246.6 83.7367 246.002 83.8805 245.376L95.3045 195.6L97.4214 186.376C97.5257 185.922 97.93 185.6 98.3961 185.6H151.779C152.239 185.6 152.64 185.914 152.75 186.36L155.028 195.6L167.294 245.36C167.449 245.991 166.972 246.6 166.323 246.6Z",
                    "fill": "url(#_R_0_-lantern-downlight)"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "g",
              "attrs": {
                "filter": "url(#_R_0_-lantern-uplight-blur)"
              },
              "children": [
                {
                  "tag": "path",
                  "attrs": {
                    "d": "M124.099 62.5996C124.398 62.5997 124.666 62.7314 124.849 62.9395C125.033 62.7315 125.3 62.5996 125.599 62.5996H177.483C178.226 62.5996 178.71 63.3811 178.379 64.0459L141.01 139.039C140.839 139.382 140.486 139.597 140.103 139.593L125.589 139.434C125.294 139.43 125.03 139.298 124.849 139.093C124.669 139.299 124.405 139.43 124.11 139.434L109.596 139.593C109.212 139.597 108.86 139.382 108.689 139.039L71.3202 64.0459C70.9889 63.3811 71.472 62.5997 72.2147 62.5996H124.099Z",
                    "fill": "url(#_R_0_-lantern-uplight)"
                  },
                  "children": []
                }
              ]
            }
          ]
        },
        {
          "tag": "g",
          "attrs": {
            "id": "lantern-cord"
          },
          "children": [
            {
              "tag": "path",
              "attrs": {
                "d": "M139.6 172.6V202.6",
                "stroke": "black",
                "strokeWidth": "2",
                "strokeLinecap": "round"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M137.6 201.6H141.6V215.6C141.6 216.704 140.704 217.6 139.6 217.6V217.6C138.495 217.6 137.6 216.704 137.6 215.6V201.6Z",
                "fill": "#793C25",
                "stroke": "black",
                "strokeWidth": "2"
              },
              "children": []
            }
          ]
        },
        {
          "tag": "g",
          "attrs": {
            "id": "lantern-body"
          },
          "children": [
            {
              "tag": "rect",
              "attrs": {
                "x": "123.6",
                "y": "185.6",
                "width": "6",
                "height": "50",
                "fill": "#793C25"
              },
              "children": []
            },
            {
              "tag": "rect",
              "attrs": {
                "x": "123.6",
                "y": "185.6",
                "width": "6",
                "height": "50",
                "fill": "url(#_R_0_-lantern-stem-light)",
                "id": "lantern-stem-glow"
              },
              "children": []
            },
            {
              "tag": "rect",
              "attrs": {
                "x": "123.6",
                "y": "185.6",
                "width": "6",
                "height": "50",
                "fill": "none",
                "stroke": "black",
                "strokeWidth": "2"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M102.6 187.6L121.448 195.521C121.571 195.573 121.702 195.6 121.836 195.6H130.933C131.077 195.6 131.219 195.569 131.35 195.509L148.6 187.6",
                "stroke": "black",
                "strokeWidth": "2",
                "strokeLinecap": "round"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M154.373 187.6H95.8097C95.1818 187.6 94.7093 187.028 94.8276 186.411L103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288L155.352 186.398C155.48 187.018 155.006 187.6 154.373 187.6Z",
                "fill": "#FFC779"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M103.1 143.288L104.611 135.411C104.701 134.94 105.113 134.6 105.593 134.6H143.865C144.339 134.6 144.749 134.933 144.844 135.398L146.47 143.288M103.1 143.288L94.8276 186.411C94.7093 187.028 95.1818 187.6 95.8097 187.6H154.373C155.006 187.6 155.48 187.018 155.352 186.398L146.47 143.288M103.1 143.288H146.47",
                "stroke": "black",
                "strokeWidth": "2",
                "strokeLinecap": "round"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M149.659 241.6C152.94 241.6 155.6 244.259 155.6 247.54V247.54C155.6 247.573 155.573 247.6 155.54 247.6L95.659 247.6C95.6262 247.6 95.5996 247.573 95.5996 247.54V247.54C95.5996 244.259 98.2593 241.6 101.54 241.6L149.659 241.6Z",
                "fill": "#793C25",
                "stroke": "black",
                "strokeWidth": "2"
              },
              "children": []
            },
            {
              "tag": "path",
              "attrs": {
                "d": "M142.659 235.6C145.94 235.6 148.6 238.259 148.6 241.54V241.54C148.6 241.573 148.573 241.6 148.54 241.6L102.659 241.6C102.626 241.6 102.6 241.573 102.6 241.54V241.54C102.6 238.259 105.259 235.6 108.54 235.6L142.659 235.6Z",
                "fill": "#793C25",
                "stroke": "black",
                "strokeWidth": "2"
              },
              "children": []
            }
          ]
        },
        {
          "tag": "g",
          "attrs": {
            "id": "lantern-bulb-glow"
          },
          "children": [
            {
              "tag": "g",
              "attrs": {
                "filter": "url(#_R_0_-lantern-bulb-blur)"
              },
              "children": [
                {
                  "tag": "circle",
                  "attrs": {
                    "cx": "125.6",
                    "cy": "164.6",
                    "r": "16",
                    "fill": "white"
                  },
                  "children": []
                }
              ]
            },
            {
              "tag": "circle",
              "attrs": {
                "cx": "125.6",
                "cy": "164.6",
                "r": "8",
                "fill": "white"
              },
              "children": []
            }
          ]
        }
      ]
    }
  ],
  "rootPresentation": true,
  "paintSlots": [
    {
      "id": "fill:solid:#ffc573:1",
      "channel": "fill",
      "paint": {
        "kind": "solid",
        "color": "#ffc573",
        "opacity": 1
      },
      "nodePaths": [
        "0.1.0.0",
        "0.1.1.0"
      ],
      "isInherited": false
    },
    {
      "id": "stop:_R_0_-lantern-downlight:0",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#ffc779",
        "opacity": 1
      },
      "nodePaths": [
        "0.0.5.0"
      ],
      "gradientId": "_R_0_-lantern-downlight",
      "stopIndex": 0,
      "label": "Gradient stop 1"
    },
    {
      "id": "stop:_R_0_-lantern-downlight:1",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#ffc779",
        "opacity": 0
      },
      "nodePaths": [
        "0.0.5.1"
      ],
      "gradientId": "_R_0_-lantern-downlight",
      "stopIndex": 1,
      "offset": "0.92844",
      "label": "Gradient stop (93%)"
    },
    {
      "id": "stop:_R_0_-lantern-uplight:0",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#ffc779",
        "opacity": 1
      },
      "nodePaths": [
        "0.0.6.0"
      ],
      "gradientId": "_R_0_-lantern-uplight",
      "stopIndex": 0,
      "label": "Gradient stop 1"
    },
    {
      "id": "stop:_R_0_-lantern-uplight:1",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#ffc779",
        "opacity": 0
      },
      "nodePaths": [
        "0.0.6.1"
      ],
      "gradientId": "_R_0_-lantern-uplight",
      "stopIndex": 1,
      "offset": "0.92844",
      "label": "Gradient stop (93%)"
    },
    {
      "id": "stroke:solid:#000000:1",
      "channel": "stroke",
      "paint": {
        "kind": "solid",
        "color": "#000000",
        "opacity": 1
      },
      "nodePaths": [
        "0.2.0",
        "0.2.1",
        "0.3.2",
        "0.3.3",
        "0.3.5",
        "0.3.6",
        "0.3.7"
      ],
      "isInherited": false
    },
    {
      "id": "fill:solid:#793c25:1",
      "channel": "fill",
      "paint": {
        "kind": "solid",
        "color": "#793c25",
        "opacity": 1
      },
      "nodePaths": [
        "0.2.1",
        "0.3.0",
        "0.3.6",
        "0.3.7"
      ],
      "isInherited": false
    },
    {
      "id": "stop:_R_0_-lantern-stem-light:0",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#ffc362",
        "opacity": 1
      },
      "nodePaths": [
        "0.0.7.0"
      ],
      "gradientId": "_R_0_-lantern-stem-light",
      "stopIndex": 0,
      "label": "Gradient stop 1"
    },
    {
      "id": "stop:_R_0_-lantern-stem-light:1",
      "channel": "stop",
      "paint": {
        "kind": "solid",
        "color": "#793c25",
        "opacity": 1
      },
      "nodePaths": [
        "0.0.7.1"
      ],
      "gradientId": "_R_0_-lantern-stem-light",
      "stopIndex": 1,
      "offset": "1",
      "label": "Gradient stop (100%)"
    },
    {
      "id": "fill:solid:#ffc779:1",
      "channel": "fill",
      "paint": {
        "kind": "solid",
        "color": "#ffc779",
        "opacity": 1
      },
      "nodePaths": [
        "0.3.4"
      ],
      "isInherited": false
    },
    {
      "id": "fill:solid:#ffffff:1",
      "channel": "fill",
      "paint": {
        "kind": "solid",
        "color": "#ffffff",
        "opacity": 1
      },
      "nodePaths": [
        "0.4.0.0",
        "0.4.1"
      ],
      "isInherited": false
    }
  ],
  "preserveColors": true
};
