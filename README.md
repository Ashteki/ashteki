# Ashteki

A web based implementation of the Ashes Ascendancy card game

## FAQ

### What is it?

This is the respository for the code that runs ashteki.com, which allows people to play Ashes Ascendancy in their browser

### Doesn't this look a lot like The Crucible Online and other sites like it?

Yep. This is a fork of the Keyteki source, with some retrofitting from ringteki.

### Can I contribute?

Sure! The code is written in node.js(server) and react.js(client). Feel free to make suggestions, implement new cards, refactor bits of the code, raise pull requests or submit bug reports. If you are going to contribute code, try and follow the style of the existing code as much as possible and talk to dijon before engaging in any big refactors. Also bear in mind there is an eslint.config.js file in the project so try to follow those rules.

[Contributing a change](#contributing-a-change) has the steps, and [docs/implementing-cards.md](docs/implementing-cards.md) shows how to write a card.

If you're not coding inclined, then just playing games on the site, and reporting bugs and issues that you find is a big help

### X Y Z doesn't work

If there's anything you can't do that you need to be able to do, let me know by raising an issue. Likewise if there's a bug, a crash, or anything amiss then let me know by raising an issue on github or visiting the Ashes discord server.

## Development

These steps run the databases (MongoDB and Redis) in Docker, and the site itself directly with Node. Get in touch as soon as you run into any hiccups.

### Set up

You only need to do this once.

1. Install [Git](https://git-scm.com/), [Node.js](https://nodejs.org/) 22 (22.12 or later) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), and start Docker Desktop.

2. Clone the repository (or your fork of it) and install the packages:

    ```
    git clone https://github.com/Ashteki/ashteki.git
    cd ashteki
    npm install
    ```

3. Create the file `config/local.json5`, which tells the site where to find the databases:

    ```
    {
        mongo: 'mongodb://127.0.0.1:27017/ashteki',
        redisUrl: 'redis://127.0.0.1'
    }
    ```

    Any other setting in `config/default.json5` can be overridden here too. Git ignores this file.

### Run the site

1. Start the databases:

    ```
    docker compose up -d
    ```

    They keep running in the background, and start again with Docker. To stop them use `docker compose stop`. Avoid `docker compose down`: the next start would have an empty database.

2. Start the lobby, which also serves the web pages:

    ```
    npm start
    ```

3. In a second terminal, start a game node, which runs the games:

    ```
    npm run game
    ```

4. Open http://localhost:4000 and register a user. The email address can be a fake one.

5. Play a game. To play against yourself, register a second user and log in as them in a private window or another browser.

The logs have some warnings about settings that aren't configured, and an error, "Could not update the leagues". Both are normal on a local site.

Changes to the client show in the browser straight away. After a change to the server or the cards, restart the lobby and the game node (Ctrl+C, then the same command again).

The card data and precon decks need no import: the lobby reads them from `data/cards/` and `data/decks/` when it starts.

### Make a user an admin

You don't need this to play or test games.

```
node server/scripts/user/makeSuperuser <username>
```

### Run the tests

The tests don't need the databases or the site to be running.

```
npm test
```

### Contributing a change

1. Fork the repository on GitHub, clone your fork, and make a branch for your change, so that your `master` can keep up with ours.
2. Make the change, with a test. [docs/implementing-cards.md](docs/implementing-cards.md) shows how for a card. In VS Code you can set breakpoints and look at the data there, which helps when a card misbehaves.
3. Run the tests and the lint (below), and try it in a game.
4. Commit and push it to your fork, and open a pull request to this repository. If it fixes an issue, put "fixes #123" in the commit message and GitHub closes the issue when it is merged.
5. Keep other work off that branch until it is merged, as anything you push to it joins the pull request.

### Coding Guidelines

All JavaScript code included in Ashteki should pass (no errors, no warnings)
linting by [ESLint](http://eslint.org/), according to the rules defined in
`eslint.config.js` at the root of this repo. To check, run

```
npm run lint
```

from repository's root.

All tests should also pass. To run these manually do:

```
npm test
```

If you are making any game engine changes, these will not be accepted without unit tests to cover them.

### Discord Discusson

[Ashes Discord Server](https://discord.gg/UU5bduq)
