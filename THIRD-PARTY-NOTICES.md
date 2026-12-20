# Third-party notices

SkyFall is MIT licensed (see [LICENSE](LICENSE)). It keeps the Opensky copyright notice there. This file lists code that SkyFall copied or ported from other projects.

## glisse

A small port of the liquid-glass approach in [glisse](https://github.com/0kzh/glisse) at commit `91ea5e93786588b57c952ba28add1a4192caecc0`, by Kelvin Zhang: the bezel profile, displacement maps, springs and press behaviour. The port is [design/glass.js](design/glass.js), rewritten in plain JavaScript, and the app's copy [app/glass.js](app/glass.js) (springs, light, press and lens, with the same MIT notice in its header). SkyFall does not depend on the npm package. See DECISIONS D12.

```
MIT License

Copyright (c) 2026 Kelvin Zhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
