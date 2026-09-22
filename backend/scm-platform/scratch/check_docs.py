import os
import re

def check_md_file(filepath):
    errors = []
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # 1. Check for unclosed brackets or brackets with placeholders
    placeholders = re.findall(r'\[(?:Enter|Describe|Write|Insert|Paste|Your|Name|App).*?\]', content, re.IGNORECASE)
    if placeholders:
        errors.append(f"Found placeholder bracketed text: {placeholders}")
    
    # 2. Check for empty header sections
    lines = content.splitlines()
    for idx, line in enumerate(lines):
        if line.strip().startswith('#') and idx < len(lines) - 1:
            next_line = lines[idx+1].strip()
            if next_line.startswith('#') or next_line == '':
                # If followed by another header or empty line, check if the header has any text
                header_text = line.lstrip('#').strip()
                if not header_text:
                    errors.append(f"Empty header on line {idx+1}")
    
    # 3. Check for broken relative links within markdown
    links = re.findall(r'\[([^\]]+)\]\(([^)]+)\)', content)
    for link_text, link_target in links:
        if link_target.startswith('http://') or link_target.startswith('https://') or link_target.startswith('#') or link_target.startswith('mailto:') or link_target.startswith('file://'):
            continue
        # Check if relative file exists
        dir_path = os.path.dirname(filepath)
        target_path = os.path.join(dir_path, link_target.split('#')[0])
        if not os.path.exists(target_path):
            errors.append(f"Broken relative link on line context: '{link_text}' -> '{link_target}' (file not found: {target_path})")
            
    return errors

def scan_dir(directory):
    print(f"Scanning directory: {directory}")
    for root, dirs, files in os.walk(directory):
        for file in files:
            if file.endswith('.md'):
                filepath = os.path.join(root, file)
                errors = check_md_file(filepath)
                if errors:
                    print(f"\nFile: {filepath}")
                    for err in errors:
                        print(f"  - {err}")

if __name__ == '__main__':
    scan_dir('d:\\SCM\\arcon_scm_docs')
    scan_dir('d:\\SCM\\scm-platform\\docs')
