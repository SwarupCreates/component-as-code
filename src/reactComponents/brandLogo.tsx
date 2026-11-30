import * as React from "react"
import { SVGProps } from "react"

const SvgComponent = (props: SVGProps<SVGSVGElement>) => (
  <svg
    width={294}
    height={201}
    viewBox="0 0 294 201"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <g id="logo">
      <path
        id="A"
        d="M145.259 7.95498L81.7842 193.13L192.195 159.792M180.998 126.455L203.391 193.13"
        strokeWidth={16}
        strokeLinejoin="bevel"
        stroke="currentColor"
      />
      <path
        id="C1"
        d="M102.563 38.8463L98.2776 7.95498L8.29195 17.542C5.43526 54.4696 22.4537 155.955 102.563 125.455"
        strokeWidth={16}
        strokeLinejoin="bevel"
        stroke="currentColor"
      />
      <path
        id="C2"
        d="M285.563 38.8463L281.278 7.95498L191.292 17.542C188.435 54.4696 205.454 155.955 285.563 125.455"
        strokeWidth={16}
        strokeLinejoin="bevel"
        stroke="currentColor"
      />
      <path
        id="eye1"
        d="M71.9984 50.955V86.8029"
        strokeWidth={16}
        strokeLinejoin="bevel"
        stroke="currentColor"
      />
      <path
        id="eye2"
        d="M261.998 50.8246V86.6725"
        strokeWidth={16}
        strokeLinejoin="bevel"
        stroke="currentColor"
      />
    </g>
  </svg>
)

export { SvgComponent as ReactComponent }
export default SvgComponent
