{
  description = "Sandboxed OpenCode environment for SITE IPCC development";

  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    jail-nix.url = "sourcehut:~alexdavid/jail.nix";
    llm-agents = {
      url = "github:numtide/llm-agents.nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs = { self, nixpkgs, flake-utils, jail-nix, llm-agents }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = import nixpkgs {
          inherit system;
        };
        jail = jail-nix.lib.init pkgs;

        opencode = llm-agents.packages.${system}.opencode2;

        baseTools = with pkgs; [
          bash
          git
          openssh
          cacert
          curl
          wget
          jq
          which
          ps
          ripgrep
          gnugrep
          gnused
          gawkInteractive
          findutils
          file
          gnumake
          gzip
          unzip
          gnutar
          diffutils
          wl-clipboard
        ];

        devTools = with pkgs; [
          nodejs_22 # matches the Node version used in CI
          wrangler # deploys the Worker and applies D1 migrations
          supabase-cli # manages the Supabase project, config and migrations
          python3 # runs the global pre-push hook
        ];

        sandboxTools = baseTools ++ devTools;

        opencode-sandboxed = jail "opencode" opencode (combinators: with combinators; [
          (set-env "GIT_TERMINAL_PROMPT" "0")
          (add-pkg-deps sandboxTools)

          network
          mount-cwd
          time-zone
          no-new-session
          wayland # for clipboard
          open-urls-in-browser

          (readonly (noescape "~/.gitconfig"))
          (readonly (noescape "~/.agents"))
          (rw-bind (noescape ".opencode-sandbox/config") (noescape "~/.config/opencode"))
          (rw-bind (noescape ".opencode-sandbox/share") (noescape "~/.local/share/opencode"))
          (rw-bind (noescape ".opencode-sandbox/state") (noescape "~/.local/state/opencode"))
        ]);

      in {
        # nix run .#opencode
        apps.opencode = {
          type = "app";
          program = "${opencode-sandboxed}/bin/opencode";
        };

        # nix develop
        devShells = {
          default = pkgs.mkShell {
            buildInputs = baseTools ++ devTools ++ [ opencode-sandboxed ];
          };
        };
      }
    );
}
