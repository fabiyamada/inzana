# in.Zana Sound Designer

A Web Audio API-based sound synthesizer with real-time visualization, ADSR envelope shaping, and musical keyboard interface.

## 🎵 Features

- **Dual Sound Sources**: Oscillators (sine, square, sawtooth, triangle) and noise generators
- **ADSR Envelope**: Attack, Decay, Sustain, Release controls for natural sound shaping
- **Audio Effects**: Lowpass/highpass/bandpass filtering with delay and reverb
- **Real-time Visualizers**: Basic waveform and advanced generative visualizations
- **Musical Keyboard**: 3-octave on-screen keyboard with computer key mapping (`a-w-s-e-d-f-t-g-y-h-u-j`)
- **Instrument Presets**: 10+ built-in instruments (Guitar, Piano, Violin, etc.)
- **Theme System**: Day/night skins with 6 color themes (Default, Teal, Purple, Magenta, Red, Green)
- **Preset Management**: Save/load custom presets as JSON files

## 🚀 Quick Start

1. Clone or download this repository
2. Open `index.html` in a modern web browser
3. Click an instrument preset or use the controls to shape your sound
4. Press **Play** or use keyboard shortcuts:
   - `Space` or `P`: Play/Stop
   - `R`: Randomize parameters
   - `S`: Stop all sounds
   - `?`: Show help

## 🎹 Keyboard Controls

- **Computer Keys**: `a-w-s-e-d-f-t-g-y-h-u-j` map to a chromatic scale starting from middle C
- **Mouse/Touch**: Click the on-screen keyboard keys
- **Multi-octave**: 3-octave range (C3 to B5) with visual key labels

## 🎨 Customization

### Adding New Themes
1. Add theme variables to `themes.css`:
```css
.theme-mytheme {
    --day-accent: #color;
    --night-accent: #color;
    /* ... other color mappings */
}
```
2. Add option to theme selector in `index.html`

### Creating Custom Presets
1. Adjust controls to desired sound
2. Click "Save Preset" to download JSON file
3. Use "Load Preset" to import saved configurations

## 🛠 Technical Details

- **Framework**: Vanilla JavaScript with Web Audio API
- **Browser Support**: Modern browsers with Web Audio API support
- **Audio Architecture**: Source → Envelope → Filter → Delay → Reverb → Master → Analyser → Output
- **No Dependencies**: Pure HTML/CSS/JS implementation

## 📄 License

MIT License - see [LICENSE](#license) section below.

## 🐛 Issues & Contributing

This is a low-maintenance project. Before opening an issue:

1. **Check existing issues** - your question might already be answered
2. **Try different browsers** - Web Audio API support varies
3. **Include browser/OS info** in bug reports
4. **Keep it simple** - this project prioritizes simplicity over features

Pull requests are welcome for bug fixes and small improvements. For major changes, please open an issue first.

## 👨‍💻 Author

Created by Fabi Yamada with love for my daughters and friends.

---

## LICENSE

MIT License

Copyright (c) 2025 Fabi Yamada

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