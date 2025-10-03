# in.Zana Sound Designer - AI Coding Instructions

## Project Overview
A Web Audio API-based sound synthesizer with real-time visualization, offering both oscillator and noise sources with ADSR envelope shaping, filtering, and delay effects. Features a musical keyboard interface and comprehensive theming system.

## Architecture & File Structure

### Core Files
- `index.html` - Main UI with embedded instrument presets and theme/skin selectors
- `app.js` - Complete audio engine (1551 lines) with Web Audio API nodes, visualizers, and keyboard handling
- `styles.css` - Base layout and component styles
- `themes.css` - Dynamic theme system with day/night skins and color variants

### Key Architectural Patterns

**Audio Node Graph**: Uses Web Audio API with this signal chain:
```
source → envelope → filter → delay (with feedback) → reverb → master → analyser → destination
```

**Dual State Management**: 
- UI controls directly reflect audio parameters
- Real-time parameter updates during playback via `setValueAtTime()`
- Preset system stores/loads complete parameter sets as JSON

**Modular Initialization**: Uses deferred DOM queries with `initUI()` called after DOM ready to handle UI element references safely.

## Critical Development Patterns

### Audio Context Management
Always resume suspended audio context before playback:
```javascript
if(ctx.state === 'suspended') await ctx.resume();
```

### Node Creation Pattern
`createNodes()` must be called before each playback session to rebuild the audio graph with current filter/delay parameters.

### ADSR Envelope Implementation
Uses exponential curves for natural-sounding envelopes:
- Attack: `exponentialRampToValueAtTime()` with min value of 0.001
- Decay/Release: Uses proper exponential timing for perceptual accuracy

### Visualizer Architecture
Two canvas-based visualizers:
- Basic waveform (analyser frequency data)
- Advanced generative (geometric shapes responding to audio)
Both use `requestAnimationFrame` loops with proper cleanup

## Theme System Implementation

**CSS Custom Properties**: Themes define `--day-*` and `--night-*` variables for colors
**Runtime Switching**: `applySkinAndTheme()` manages CSS classes and `--accent-color` override
**Persistence**: Theme preferences saved to localStorage as `soundapp-skin` and `soundapp-theme`

Example theme structure:
```css
.theme-teal {
    --day-accent: #0ea5a4;
    --night-accent: #0ea5a4;
    /* ... other color mappings */
}
```

## Instrument Preset System

Presets are embedded as `data-preset` attributes in HTML buttons containing complete JSON parameter sets. The `applyPresetToUI()` function maps preset values to form controls.

Example preset structure:
```json
{
    "sourceType": "osc",
    "waveform": "sawtooth", 
    "freq": "330",
    "attack": "0.005",
    "filterType": "lowpass",
    "cutoff": "1200"
}
```

## Musical Keyboard Integration

**Computer Key Mapping**: `a-w-s-e-d-f-t-g-y-h-u-j` maps to chromatic scale starting from middle C
**Frequency Calculation**: `freq = baseFreq * Math.pow(2, semitoneOffset / 12)`
**Multi-octave UI**: Creates white/black key visual layout with proper CSS positioning

## Development Workflows

### Adding New Effects
1. Create new Web Audio nodes in `createNodes()`
2. Insert into signal chain after filter node
3. Add UI controls in `index.html`
4. Wire control events in `initUI()`
5. Update preset save/load to include new parameters

### Extending Visualizers
- Modify `startVisualizer()` or `startAdvancedVisualizer()` functions
- Access audio data via `nodes.analyser.getByteFrequencyData()`
- Use proper canvas resizing with `resizeVisualizer()` pattern

### Theme Development
1. Add new theme class in `themes.css` with full day/night variable sets
2. Add option to theme selector in `index.html`
3. Test with both skin modes for proper contrast

## Common Gotchas

- **Audio Context State**: Always check for suspended state before audio operations
- **Parameter Timing**: Use `setValueAtTime()` for immediate changes, not direct value assignment
- **Envelope Edge Cases**: Attack/decay/release values of 0 can cause audio artifacts
- **Memory Management**: Clean up audio sources in `activeSources` array to prevent memory leaks
- **Theme Persistence**: Default theme requires special `--accent-color` runtime override logic

## Testing Approach

- **Cross-browser**: Test Web Audio API compatibility (modern browsers only)
- **Performance**: Monitor with many active sources and complex delay feedback
- **UI Responsiveness**: Verify theme switching and preset loading work correctly
- **Audio Quality**: Test envelope shapes with various attack/release combinations