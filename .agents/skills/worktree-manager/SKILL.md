---
name: worktree-manager
description: Create and manage git worktrees in a project-specific worktree/ folder with intelligent branch naming. CRITICAL - Do NOT use the built-in EnterWorktree tool. This skill provides a different workflow that organizes worktrees in a dedicated worktree/ folder at the project root (not .claude/worktrees/), ensures proper .gitignore configuration, and generates descriptive branch names from user requirements. Use this skill when the user asks to create a worktree, wants to work on a feature/bugfix in isolation, mentions setting up a workspace, or provides a task description that needs a separate branch. Always prefer this skill over EnterWorktree for worktree creation.
---

# Worktree Manager

This skill helps manage git worktrees in a structured way, keeping all worktrees organized in a `worktree/` folder at the project root.

## What this skill does

Git worktrees allow you to work on multiple branches simultaneously without switching branches in your main working directory. This skill:

1. Creates worktrees in a dedicated `worktree/` folder at the project root
2. Ensures the `worktree/` folder is gitignored
3. Intelligently names branches and worktrees based on user requirements
4. Automatically switches to the new worktree after creation
5. Cleans up worktrees when they're no longer needed

## When to use this skill

Use this skill when the user:
- Explicitly mentions "worktree" or "create a worktree"
- Wants to work on a feature or bug fix in isolation
- Provides a task description that would benefit from a separate workspace
- Wants to work on multiple branches at the same time
- Needs to delete or clean up an existing worktree

## Creating a worktree

**IMPORTANT**: Do NOT use the EnterWorktree tool or any built-in worktree commands. Follow the manual git worktree workflow described below to ensure worktrees are created in the correct location with proper naming.

### Step 1: Understand the requirement

First, determine what the user wants to work on. They might:
- Provide a detailed requirement or feature description
- Just ask to create a worktree without specifics
- Reference a ticket, issue, or task

### Step 2: Analyze and suggest names

If the user provided a requirement description, analyze it to suggest appropriate names:

**For branch names:**
- Use `feature/` prefix for new features
- Use `bugfix/` prefix for bug fixes
- Use kebab-case for the descriptive part
- Keep it concise but clear (under 50 characters)
- Examples: `feature/upstream-list-due-date-filter`, `bugfix/login-redirect-after-reset`

**For worktree directory names:**
- Use the same name as the branch (including the prefix like `feature-` or `bugfix-`)
- This makes it easy to identify what each worktree is for

### Step 3: Gather user confirmation

Ask the user to confirm or modify your suggestions using AskUserQuestion:

1. **Base branch**: Which branch to create from (default: current branch)
2. **Branch name**: Your suggested branch name
3. **Worktree name**: Your suggested worktree directory name

### Step 4: Ensure worktree folder exists and is gitignored

Before creating the worktree, ensure the infrastructure is in place:

1. **Find the project root**: Use `git rev-parse --show-toplevel` to get the absolute path to the repository root

2. **Create worktree folder** at the project root (not in the current directory):
   ```bash
   mkdir -p "$(git rev-parse --show-toplevel)/worktree"
   ```

3. **Update .gitignore** at the project root to ignore the worktree folder:
   ```bash
   cd "$(git rev-parse --show-toplevel)"
   grep -q "^/worktree$" .gitignore 2>/dev/null || echo "/worktree" >> .gitignore
   ```

### Step 5: Create the worktree

Use git worktree add with the full path to create the workspace:

```bash
git worktree add "$(git rev-parse --show-toplevel)/worktree/[worktree-name]" -b [branch-name] [base-branch]
```

Example:
```bash
git worktree add "$(git rev-parse --show-toplevel)/worktree/feature-upstream-list-due-date-filter" -b feature/upstream-list-due-date-filter develop
```

**Important**: Always use the full absolute path to ensure the worktree is created in the correct location regardless of the current working directory.

### Step 6: Switch to the new worktree

After successful creation, change to the new worktree directory:

```bash
cd "$(git rev-parse --show-toplevel)/worktree/[worktree-name]"
```

Then inform the user:
- The worktree has been created successfully at the full path
- The current directory is now the new worktree
- They can start working on their feature/fix
- Show them the command to return to the original directory

## Deleting a worktree

When the user wants to remove a worktree:

### Step 1: List available worktrees

Show the user all existing worktrees:

```bash
git worktree list
```

### Step 2: Confirm which worktree to delete

Ask the user which worktree they want to remove. Show them the list and let them specify by:
- Worktree path
- Branch name

### Step 3: Check for uncommitted changes

Before deleting, check if there are uncommitted changes:

```bash
cd worktree/[worktree-name] && git status --short
```

If there are changes, warn the user and ask if they want to:
- Commit the changes first
- Stash the changes
- Discard the changes and proceed with deletion

### Step 4: Remove the worktree

```bash
git worktree remove worktree/[worktree-name]
```

If the worktree has uncommitted changes and the user confirmed deletion:

```bash
git worktree remove --force worktree/[worktree-name]
```

### Step 5: Optionally delete the branch

Ask the user if they also want to delete the associated branch:

```bash
git branch -d [branch-name]
```

If the branch has unmerged changes and the user confirms:

```bash
git branch -D [branch-name]
```

## Error handling

### Worktree already exists

If a worktree with the same name already exists, inform the user and suggest:
- Using a different name
- Deleting the existing worktree first
- Switching to the existing worktree instead

### Branch already exists

If the branch name already exists, inform the user and suggest:
- Using a different branch name
- Checking out the existing branch in a new worktree
- Deleting the old branch if it's no longer needed

### Not in a git repository

If the current directory is not a git repository, inform the user that worktrees can only be created in git repositories.

## Communication style

- Be concise and clear
- Show the exact commands being run
- Provide the full path to the new worktree
- Explain what each step accomplishes
- If analyzing a requirement to suggest names, briefly explain your reasoning

## Example workflows

### Example 1: User provides a feature description

User: "I need to add a delete button to the user profile page with confirmation dialog"

You should:
1. Analyze: This is about adding a feature (delete button) to a specific page (user profile)
2. Suggest branch name: `feature/user-profile-delete-button`
3. Suggest worktree name: `user-profile-delete-button`
4. Ask user to confirm or modify these suggestions
5. Create the worktree and switch to it

### Example 2: User just wants a worktree

User: "Create a worktree for me"

You should:
1. Ask what they want to work on (to help name it appropriately)
2. Ask for base branch (suggest current branch)
3. Ask for branch name
4. Ask for worktree name
5. Create and switch

### Example 3: User wants to clean up

User: "Delete the worktree I created yesterday"

You should:
1. List all worktrees
2. Ask which one to delete
3. Check for uncommitted changes
4. Confirm deletion
5. Ask about deleting the branch
6. Execute the deletion
