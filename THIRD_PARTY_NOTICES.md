# Third-Party Notices

## Prism

The generated-code viewer bundles Prism for JSX and TSX tokenization. Copyright © 2012 Lea Verou. [MIT license](public/licenses/Prism-LICENSE.txt).

## Google Material Symbols

Component as Code bundles an official Google Fonts Material Symbols Outlined WOFF2 subset under the [Apache License 2.0](public/fonts/Material-Symbols-LICENSE.txt). The subset covers the ligatures in [the icon registry](src/components/iconRegistry.ts) with variable fill and optical size and fixed weight 400 and grade 0. [Subset request](https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0..1,0&icon_names=add,ads_click,align_horizontal_center,align_horizontal_left,align_horizontal_right,align_vertical_bottom,align_vertical_center,align_vertical_top,arrow_back,arrow_downward,arrow_outward,arrow_range,arrow_selector_tool,arrow_upward,article,category,center_focus_strong,check,chevron_right,close,code,coffee,colorize,content_copy,contrast,conversion_path,dark_mode,delete,description,design_services,devices,download,edit,error,expand_more,filter_list,fit_screen,flip,folder,format_align_center,format_align_justify,format_align_left,format_align_right,grid_view,height,history,horizontal_distribute,install_desktop,keyboard,layers,light_mode,line_weight,login,logout,new_releases,open_in_new,open_with,palette,pan_tool,play_arrow,play_pause,progress_activity,radio_button_unchecked,rectangle,redo,refresh,remove,restart_alt,rotate_90_degrees_ccw,rotate_90_degrees_cw,science,search,select_all,sports_esports,stylus_fountain_pen,swap_horiz,timer,title,touch_app,undo,ungroup,upload_file,verified,vertical_distribute,visibility,visibility_off&display=block)

The Symbols browser ships the original 24 px [check_box SVGs](https://github.com/google/material-design-icons/tree/master/symbols/web/check_box) in Outlined, Rounded and Sharp as family specimens. The Select, idle Pan and Pen cursors use the official 24 px filled [arrow_selector_tool](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/arrow_selector_tool/fill1/24px.svg), [pan_tool](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/pan_tool/fill1/24px.svg) and [stylus_fountain_pen](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/stylus_fountain_pen/fill1/24px.svg) paths. They retain upstream viewBoxes and path data, add a cursor contrast outline and rotate and position the nib. The closed hand is a CAC cursor asset. The mobile menu uses the proportions of the official [menu symbol](https://github.com/google/material-design-icons/tree/master/symbols/web/menu/materialsymbolsoutlined) for its animated bars.

The contextual Pen cursors retain the nib asset and add a scaled official [add](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/add/fill1/24px.svg), [remove](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/remove/fill1/24px.svg), or [radio_button_unchecked](https://fonts.gstatic.com/s/i/short-term/release/materialsymbolsoutlined/radio_button_unchecked/fill1/24px.svg) badge. The badge transforms and contrast treatments are CAC additions. The source path geometry and nib hotspot are preserved.

The Text tool bundles Google's Material Symbols Outlined `title` as its original 24 px SVG geometry, mirrored by
[Material Symbols title-outline](https://plainicons.com/icons/material-symbols/title-outline), under Apache 2.0.
Its filled variant uses the same geometry.

## tech-stack-icons

Component as Code extracts selected SVG brand marks (`react`, `typescript`, `motion`, `css3`) at build time from `tech-stack-icons` (`https://tech-stack-icons.com`).

- **Author:** Eugenio Ciccale
- **License:** MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.


## @material/material-color-utilities

Component as Code uses `@material/material-color-utilities` (`Material Color Utilities`) on demand for custom Material You tonal palette generation from user seed colors.

- **Copyright:** Google LLC
- **License:** Apache License, Version 2.0 (`http://www.apache.org/licenses/LICENSE-2.0`)

## Native text Google Fonts

CAC’s native text catalog derives family names and supported variants from [Google Fonts family metadata](https://github.com/google/fonts). When a font is selected or previewed, the app requests its [Google Fonts CSS2 stylesheet](https://developers.google.com/fonts/docs/css2) by family and style; no project text is sent. Native text font binaries are not redistributed in this repository or in Starter ZIPs. The Starter ZIP links to the selected fonts; the isolated CAC preview intentionally falls back to system fonts when the web font is unavailable.

If you choose to self-host an exported font, obtain the file and preserve the copyright and license notices supplied for that family upstream. See [Google Fonts licensing and usage](https://developers.google.com/fonts/faq). System fonts follow the platform’s own licensing.
