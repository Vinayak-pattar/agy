from flask import Flask, jsonify, render_template, request
import urllib.request
import xml.etree.ElementTree as ET
import re
import html

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        # Fetch the XML feed
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
        
        # Parse Atom XML
        root = ET.fromstring(xml_data)
        namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
        
        parsed_entries = []
        entries = root.findall('atom:entry', namespaces)
        
        for entry in entries:
            title_el = entry.find('atom:title', namespaces)
            date_str = title_el.text.strip() if title_el is not None else "Unknown Date"
            
            updated_el = entry.find('atom:updated', namespaces)
            updated_str = updated_el.text.strip() if updated_el is not None else ""
            
            link_el = entry.find('atom:link', namespaces)
            link_url = ""
            if link_el is not None:
                link_url = link_el.attrib.get('href', '')
            
            content_el = entry.find('atom:content', namespaces)
            content_html = content_el.text if content_el is not None else ""
            
            # Parse individual updates from the HTML content
            items = []
            if content_html:
                # Split content_html by <h3>Type</h3>
                parts = re.split(r'<h3>(.*?)</h3>', content_html)
                if len(parts) == 1:
                    # No <h3> tags, parse as single General entry
                    items.append({
                        'type': 'General',
                        'body': content_html.strip()
                    })
                else:
                    for i in range(1, len(parts), 2):
                        item_type = parts[i].strip()
                        item_body = parts[i+1].strip()
                        items.append({
                            'type': item_type,
                            'body': item_body
                        })
            else:
                items.append({
                    'type': 'General',
                    'body': 'No details available.'
                })
            
            parsed_entries.append({
                'date': date_str,
                'updated': updated_str,
                'link': link_url,
                'items': items
            })
            
        return {'success': True, 'data': parsed_entries}
    except Exception as e:
        return {'success': False, 'error': str(e)}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    result = fetch_and_parse_feed()
    return jsonify(result)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
