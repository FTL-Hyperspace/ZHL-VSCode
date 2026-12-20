# ZHL for Visual Studio Code

This extention provides langage support for the proprietary `.zhl` file format found in both [FTL: Hyperspace](https://github.com/FTL-Hyperspace/FTL-Hyperspace) and [REPENTOGON](https://github.com/TeamREPENTOGON/REPENTOGON).
Both projects derived their own version of the ZHL library, originally by _kilburn, for different purposes, and therefore have a slightly different syntax. The plugin automatically detects and supports either.
Files in a `libzhl/functions` folder with an `ExtraTypes` file use the REPENTOGON dialect, all other `.zhl` files, the original ZHL included, use the FTL: Hyperspace one. *Change Language Mode* picks the other dialect, also for files without the `.zhl` extension.

## Features

- **Highlighting** of signatures, declarations, `struct Foo {{ auto foo; }}` blocks with embedded C++ and preprocessor conditions, in the colors of the C++ grammar
- **Diagnostics** for mistakes libzhlgen would reject or silently get wrong
- **Hover documentation** for every signature symbol, keyword, calling convention and directive
- **Go to Definition** into the generated headers, `FTLGameStripped.h` and other `.zhl` files
- **Completion** of keywords, types, `Class::` members, redirect targets, registers and macros
- **Outline** with structs, vtables and their slots, functions and variables
- **Snippets** and a file icon

## Diagnostics

- signatures: odd signature length, a split byte, `@` always upfront, invalid characters or whitespaces, signature without a declaration and a bunch more
- preprocessor: unsupported directives (`#define`, `#include` …), not-closed `#if`/`#else`/`#endif`, `#elif`, syntax errors in conditions, structs inside `#if`
- declarations: missing `;` or `:`, `declare` with a signature, `override` or `[N]:` outside a vtable block, `redirect` without a mode or target, a target that does not fit its mode, `noop` without a capture and all sorts of other invalid stuff

Can be turned off `"zhl.diagnostics.enable": false`.

The full documentation of all of features sits at each `Global.zhl` file in a comment block, at the main repository.

## Hover and Go to Definition

Hover shows the documentation text from `Global.zhl` of the same platform and version.

Go to Definition (F12, Cmd/Ctrl+Click) searches in this order:

1. `generated/FTLGame<Platform>.h`
2. `libzhlgen/test/functions/<platform>/FTLGameStripped*.h`
3. `struct` blocks and declarations in the `.zhl` files of the current version

## Completion

| After | Suggests |
|---|---|
| start of a declaration | ZHL keywords, calling conventions, types & structs |
| `Class::` | methods, fields and nested structs from the headers, functions of the `.zhl` files |
| `redirect` | `funcMode`, `sigMode`, `relMode` |
| `->{` | ZHL functions (matched & declared) as redirect targets |
| `int a<`, `Vector f<` | registers of the platform |
| `#`, `#ifdef`, `#if` | directives, `defined` and macros |

## Examples
### FTL: Hyperspace
<img width="411.5" height="302.5" alt="Bildschirmfoto 2026-12-18 um 08 51 34" src="https://github.com/user-attachments/assets/c8634af6-6e46-48c3-ac33-11500194cb38" />

### REPENTOGON
<img width="444.5" height="329.5" alt="Bildschirmfoto 2026-12-18 um 08 49 22" src="https://github.com/user-attachments/assets/68be41fa-3372-4c4e-9592-1d74f91b4443" />

## Colors

Signature symbols use `constant.other.placeholder.*.zhl` (like `%d`), wildcards
`constant.character.escape.wildcard.zhl` (like `\n`) and hex bytes `string.quoted.double.hex.zhl`.
*Developer: Inspect Editor Tokens and Scopes* shows the scope under the cursor. To change them:

```jsonc
"editor.tokenColorCustomizations": {
  "textMateRules": [
    { "scope": "constant.character.escape.wildcard.zhl", "settings": { "foreground": "#808080" } },
    { "scope": "constant.other.placeholder.vtable.zhl", "settings": { "foreground": "#B267E6" } }
  ]
}
```

## License

GPL-3.0-or-later, see [LICENSE](LICENSE).
