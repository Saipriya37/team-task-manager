from flask import Flask, render_template, request, redirect, session
from flask_sqlalchemy import SQLAlchemy

app = Flask(__name__)
app.secret_key = "secret123"

app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///database.db'
db = SQLAlchemy(app)

# -------- MODELS -------- #

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(100), unique=True)
    password = db.Column(db.String(100))
    role = db.Column(db.String(10))


class Project(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100))
    created_by = db.Column(db.Integer)


class Task(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(100))
    status = db.Column(db.String(20))
    assigned_to = db.Column(db.Integer)
    project_id = db.Column(db.Integer)


# -------- ROUTES -------- #

@app.route('/')
def home():
    return redirect('/login')


@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        user = User(
            username=request.form['username'],
            password=request.form['password'],
            role=request.form['role']
        )
        db.session.add(user)
        db.session.commit()
        return redirect('/login')

    return render_template('signup.html')


@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        user = User.query.filter_by(
            username=request.form['username'],
            password=request.form['password']
        ).first()

        if user:
            session['user_id'] = user.id
            session['role'] = user.role
            return redirect('/dashboard')

    return render_template('login.html')


@app.route('/dashboard')
def dashboard():
    if 'user_id' not in session:
        return redirect('/login')

    tasks = Task.query.all()
    projects = Project.query.all()
    users = User.query.all()

    return render_template('dashboard.html',
                           tasks=tasks,
                           projects=projects,
                           users=users,
                           role=session['role'])


@app.route('/create_project', methods=['POST'])
def create_project():
    if session.get('role') != 'admin':
        return "Only admin can create projects"

    project = Project(
        name=request.form['name'],
        created_by=session['user_id']
    )
    db.session.add(project)
    db.session.commit()
    return redirect('/dashboard')


@app.route('/add_task', methods=['POST'])
def add_task():
    task = Task(
        title=request.form['title'],
        status="Pending",
        assigned_to=request.form['assigned_to'],
        project_id=request.form['project_id']
    )
    db.session.add(task)
    db.session.commit()
    return redirect('/dashboard')


@app.route('/update_task/<int:id>')
def update_task(id):
    task = Task.query.get(id)
    task.status = "Completed"
    db.session.commit()
    return redirect('/dashboard')


@app.route('/logout')
def logout():
    session.clear()
    return redirect('/login')


# -------- RUN -------- #

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    app.run(debug=True)