# blood-cli

A command-line application library for [Blood](https://github.com/anomalyco/blood) 0.0.19 and later:
nested commands, typed flags, generated help, and shell completion.

- Commands with aliases, categories, default commands, and before and after hooks
- Flags of type bool, string, int64, uint64, float64, duration, and path, plus string, int64, and
  float64 slices
- Short and long names, defaults, required flags, repeated flags, and environment variables
- `--flag=value`, `--flag value`, combined switches such as `-ab`, and `--` to end the flags
- `--help`, `--version`, and exit codes
- bash and fish completion
- No dependencies and no capabilities: the package declares `caps: []`, so parsing runs entirely
  in memory

## Usage

Add the package:

```sh
blood pkg add github:aperturerobotics/blood-cli@<commit> --name cli
```

The package is named `cli` and its namespace is `blood_cli`, because Blood's standard library
already defines `cli.Command`.

Describe what the program can do as an enum, attach its variants to commands, and handle them in one
`match`:

```blood
namespace hello

/// Action is everything the program can do.
@derive(Copy)
pub enum Action { Greet, AddUser }

/// build describes the command line.
priv fn build() -> blood_cli.App<Action> {
    let app: blood_cli.App<Action> = blood_cli.App.new(blood_cli.Command {
        name: "hello",
        usage: "greet people",
        action: .Some(Action.Greet),
        flags: [
            .{ name: "name", aliases: ["n"], value: .String("World"), usage: "greet `NAME`", env_vars: ["HELLO_NAME"] },
            .{ name: "wait", value: .Duration(std.time.seconds(1)), usage: "how long to wait" },
        ],
    })
    app.version = "1.0.0"
    app.group(.{ name: "users", usage: "manage users" }) { users =>
        users.command(.{ name: "add", usage: "add a user", args_usage: "NAME", action: .Some(.AddUser) })
    }
    app
}

/// perform runs one action.
priv fn perform(action: Action, context: blood_cli.Context) needs { std.sys.Stdio } fails { blood_cli.ExitError } {
    match action {
        .Greet => say("Hello, ${context.string("name")}")?,
        .AddUser => {
            let .Some(name) = context.args().first() else { fail blood_cli.ExitError { code: 2, message: "NAME is missing" } }
            say("Added ${name}")?
        },
    }
}

/// say prints a line and turns a broken output into an exit status.
priv fn say(line: str) needs { std.sys.Stdio } fails { blood_cli.ExitError } {
    try { std.sys.Stdio.write_out("${line}\n")? } catch {
        std.sys.IoError { .. } => { fail blood_cli.ExitError { message: "cannot write to standard output" } },
    }
}

/// main connects the process to the app and returns the exit status.
pub fn main() -> u8 needs { std.sys.Env, std.sys.Stdio } fails { std.sys.IoError } {
    let report = blood_cli.run(build(), std.os.args(), std.sys.Env.vars()) { action, context => try perform(action, context) }
    if !report.stderr.is_empty() { std.sys.Stdio.eprintln(report.stderr.trim_end()) }
    std.sys.Stdio.write_out(report.stdout)?
    report.code
}
```

[`examples/greet`](examples/greet/greet.blood) is a complete program:

```sh
blood build examples/greet -o greet
./greet --name Alice
./greet add -i 1,2 -i 3
./greet --help
```

## Flags

A flag's type is the variant of its default `value`. Read it with the matching getter, such as
`context.int64("count")`. Asking for a name that is not defined, or with the wrong type, is a
programming error and traps. `context.value(name)` returns an `Option` instead, and
`context.is_set(name)`, `context.source(name)`, and `context.count(name)` say how a flag was given.

- The command line wins over the environment, which wins over the default.
- The first use of a slice flag replaces its default and later uses add to it. One argument may hold
  several items separated by `slice_separator`.
- A subcommand also accepts the flags of the commands above it.
- In a command without subcommands, flags and arguments can come in any order. Otherwise flags come
  before the subcommand's name.

## Hooks and exit codes

`before` and `after` are actions too, and go through the same handler. The `before` hooks run from the
root command down, and the `after` hooks run back up even when something failed. The program exits
with the code of the first `ExitError`.

| Code | Meaning |
| --- | --- |
| 0 | success, help, or version |
| 1 | the default `ExitError`, or a mistake in the app's own definition |
| 2 | bad, missing, or unknown flags |
| 3 | unknown command |

## Testing

`blood_cli.run` takes the arguments and environment as values and returns a `Report` with the output and
the exit code, so a test needs no process:

```blood
test "greets by name" {
    let report = blood_cli.run(build(), ["--name", "Al"], []) { _, context =>
        assert context.string("name") == "Al"
        .Ok(())
    }
    assert report.code == 0
}
```

`blood_cli.resolve` stops before running the action.

## Shell completion

`app.fish_completion()` returns a self-contained fish script. `app.bash_completion()` returns a bash
script that asks the program for completions, so set `app.completion = true` as well. The example
prints both:

```sh
source <(greet completion bash)
greet completion fish > ~/.config/fish/completions/greet.fish
```

## Credits

The design follows [aperturerobotics/cli](https://github.com/aperturerobotics/cli), a Go library based
on [urfave/cli](https://github.com/urfave/cli).

## License

[MIT](LICENSE)
