# Relay

A page listing our projects with their links, saved code and ideas. It is hosted on GitHub Pages and has no server or database.

This repo and the page are public, so **never put project details here**. The page is empty until someone signs in with a GitHub token, then loads everything from our private repos.

- **Add or change a project:** click Edit projects on the page.
- **Descriptions and live sites** come from each repo's About section on GitHub.
- **Save latest** saves the artifact's current code to the project's repo.
- **Add idea** opens a new GitHub issue that goes on the Ideas board.

## Tokens

Each person makes their own fine-grained token, following the steps on the sign-in screen: all repositories, **Contents: read** and **Actions: read and write**. When it expires, make a new one and sign in again.

The token stays in that browser's local storage. Every Pages site under this organization shares that storage, so don't host code you don't trust on the organization's Pages.

## Changing the page

There is nothing to build. Run `npx serve` to try it locally. Pushing to `main` publishes it. Settings are in `config.js`.
